'use client'

import { useState, useTransition, useEffect, useMemo, useCallback, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import { BRAND_PRIMARY_HEX, CHART_COLORS_HEX, BORDER_LIGHT_HEX, MUTED_FG_LIGHT_HEX } from '@/lib/theme'

import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
    Dialog, DialogContent, DialogDescription, DialogFooter,
    DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Amount } from '@/components/ui/amount'
import { Badge } from '@/components/ui/badge'
import { KpiCard } from '@/components/ui/kpi-card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { formatARS, formatCuota } from '@/lib/format'
import { MONTHS_ES, formatDate, todayLocal, daysInMonth, isInMonth, yearOptions } from '@/lib/dates'
import { buildInstallments } from '@/lib/installments'
import { useChartTheme } from '@/lib/use-chart-theme'
import { cn } from '@/lib/utils'
import {
    ArrowUpRight, ArrowDownRight, Wallet, Plus, Trash2,
    Pencil, Loader2, Inbox, CreditCard, ArrowUp, ArrowDown, Download, Search, X, RefreshCw, Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts'
import { getTransactions, addTransaction, updateTransaction, deleteTransaction, deleteInstallmentGroup, getCategoriesByType } from './actions'
import { CsvImportDialog } from './CsvImportDialog'
import { createCard } from '@/app/dashboard/tarjetas/actions'
import { applyRecurring, applyAllPendingRecurring, getRecurringApplied } from '@/app/dashboard/configuracion/actions'

// ==================== TYPES ====================

type TxRow = {
    id: string; description: string | null; amount: number;
    category: string | null; transaction_type: string | null;
    transaction_date: string; card_id: string | null;
    cuota_actual: number | null; total_cuotas: number | null;
    installment_group_id: string | null;
}
type CatRow = { id: string; name: string }
type CardRow = { id: string; name: string; card_type: string; color: string | null }
type BudgetRow = { id: string; category_name: string; monthly_amount: number }
type RecurringRow = {
    id: string
    description: string
    amount: number
    category: string | null
    transaction_type: string
    card_id: string | null
    day_of_month: number
    is_active: boolean
    cards: { name: string } | null
}
type RecurringAppliedRow = {
    id: string
    recurring_id: string
    applied_month: number
    applied_year: number
    transaction_id: string | null
}
type SortKey = 'fecha' | 'categoria' | 'tarjeta' | 'tipo' | 'monto'

const CHART_THEME_VARS = ['--border', '--muted-foreground']
const CHART_THEME_FALLBACKS = [BORDER_LIGHT_HEX, MUTED_FG_LIGHT_HEX]
const ITEMS_PER_PAGE = 10

// Escapa una celda CSV: comillas/comas/saltos de línea, y prefija ' a celdas
// que empiezan con = + - @ para que Excel no las ejecute como fórmula.
function csvCell(value: string | number): string {
    let s = String(value)
    if (/^[=+\-@]/.test(s)) s = `'${s}`
    if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`
    return s
}

// ==================== MAIN COMPONENT ====================

interface Props {
    initialTransactions: TxRow[]
    initialMonth: number
    initialYear: number
    expenseCategories: CatRow[]
    incomeCategories: CatRow[]
    initialCards: CardRow[]
    initialBudgets: BudgetRow[]
    initialRecurring: RecurringRow[]
    initialRecurringApplied: RecurringAppliedRow[]
}

export default function IngresosEgresosClient({
    initialTransactions,
    initialMonth,
    initialYear,
    expenseCategories,
    incomeCategories,
    initialCards,
    initialBudgets,
    initialRecurring,
    initialRecurringApplied,
}: Props) {
    const [transactions, setTransactions] = useState(initialTransactions)
    const [cards, setCards] = useState<CardRow[]>(initialCards)
    const [recurring] = useState<RecurringRow[]>(initialRecurring)
    const [recurringApplied, setRecurringApplied] = useState<RecurringAppliedRow[]>(initialRecurringApplied)
    const [month, setMonth] = useState(String(initialMonth))
    const [year, setYear] = useState(String(initialYear))
    // ?add=1 abre el diálogo de alta directamente (CTA del Dashboard)
    const searchParams = useSearchParams()
    const [addOpen, setAddOpen] = useState(searchParams.get('add') === '1')
    const [csvOpen, setCsvOpen] = useState(false)
    const [editTx, setEditTx] = useState<TxRow | null>(null)
    const [deleteTx, setDeleteTx] = useState<TxRow | null>(null)
    const [isLoadingTransactions, setIsLoadingTransactions] = useState(false)
    const [isPending, startTransition] = useTransition()
    const [error, setError] = useState<string | null>(null)
    const [dynamicCats, setDynamicCats] = useState<CatRow[]>([])
    const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: 'asc' | 'desc' }>({ key: 'fecha', direction: 'desc' })
    const [searchQuery, setSearchQuery] = useState('')
    const [filterType, setFilterType] = useState<'all' | 'income' | 'expense'>('all')
    const [currentPage, setCurrentPage] = useState(1)
    const { colors: [chartBorder, chartMutedFg], prefersReducedMotion } = useChartTheme(CHART_THEME_VARS, CHART_THEME_FALLBACKS)
    const chartColors = useMemo(() => ({ border: chartBorder, mutedFg: chartMutedFg }), [chartBorder, chartMutedFg])
    const years = useMemo(() => yearOptions(), [])
    // Período visible: toda fila que se muestre o se sume a un KPI tiene que caer acá
    const monthNum = Number(month)
    const yearNum = Number(year)

    // Refetch transactions + recurrentes aplicadas when month/year changes.
    // Se saltea el primer render: el SSR de page.tsx ya trajo estos mismos datos
    // (evita query duplicada y flash de skeleton al montar).
    const isFirstMonthEffect = useRef(true)
    useEffect(() => {
        if (isFirstMonthEffect.current) {
            isFirstMonthEffect.current = false
            return
        }
        let cancelled = false
        async function fetch() {
            setIsLoadingTransactions(true)
            const [res, appliedRes] = await Promise.all([
                getTransactions(monthNum, yearNum),
                getRecurringApplied(monthNum, yearNum),
            ])
            if (!cancelled) {
                if (res.data) {
                    setTransactions(res.data)
                    setCurrentPage(1)
                } else if (res.error) {
                    toast.error('⚠ No pudimos cargar las operaciones del mes. Probá de nuevo.')
                }
                if (appliedRes.data) setRecurringApplied(appliedRes.data)
                setIsLoadingTransactions(false)
            }
        }
        fetch()
        return () => { cancelled = true }
    }, [monthNum, yearNum])

    // KPIs
    const totalIncome = useMemo(() => transactions.filter((t: TxRow) => t.transaction_type === 'income').reduce((s: number, t: TxRow) => s + t.amount, 0), [transactions])
    const totalExpense = useMemo(() => transactions.filter((t: TxRow) => t.transaction_type === 'expense').reduce((s: number, t: TxRow) => s + t.amount, 0), [transactions])
    const balance = useMemo(() => totalIncome - totalExpense, [totalIncome, totalExpense])

    // Fetch categories by type when add/edit form type changes
    const fetchCategoriesForType = useCallback(async (type: string) => {
        if (type === 'expense') setDynamicCats(expenseCategories.length > 0 ? expenseCategories : await getCategoriesByType('expense'))
        else setDynamicCats(incomeCategories.length > 0 ? incomeCategories : await getCategoriesByType('income'))
    }, [expenseCategories, incomeCategories])

    function handleAdd(formData: FormData) {
        const previousTransactions = [...transactions]
        const isInstallment = formData.get('isInstallment') === 'true'
        const installmentsCount = parseInt(formData.get('installmentsCount') as string) || 1
        const txType = formData.get('transaction_type') as string
        const description = formData.get('description') as string
        const amount = Number(formData.get('amount'))
        const category = formData.get('category') as string
        const dateStr = (formData.get('date') as string) || todayLocal()
        const cardId = (formData.get('card_id') as string) || null

        let optimisticRows: TxRow[]

        if (isInstallment && txType === 'expense' && installmentsCount > 1) {
            optimisticRows = buildInstallments(amount, installmentsCount, dateStr).map((cuota, i) => ({
                ...cuota,
                id: `temp-${Date.now()}-${i}`,
                description,
                category: category || null,
                transaction_type: txType,
                card_id: cardId,
                installment_group_id: null,
            }))
        } else {
            optimisticRows = [{
                id: `temp-${Date.now()}`,
                description,
                amount,
                category: category || null,
                transaction_type: txType,
                transaction_date: dateStr,
                card_id: cardId,
                cuota_actual: null,
                total_cuotas: null,
                installment_group_id: null,
            }]
        }

        // Solo se muestran las filas del período visible: una cuota de noviembre o
        // una operación fechada en otro mes no puede sumar a los KPIs de este.
        const visibleRows = optimisticRows.filter((t) => isInMonth(t.transaction_date, monthNum, yearNum))
        setTransactions((prev: TxRow[]) => [...visibleRows, ...prev])
        setAddOpen(false)

        startTransition(async () => {
            const result = await addTransaction(formData)
            if (result.error) {
                setTransactions(previousTransactions)
                setError(result.error)
                toast.error("⚠ No pudimos guardar la operación. Probá de nuevo.")
                setAddOpen(true)
                return
            }
            setError(null)
            if (visibleRows.length === 0) {
                // Se guardó fuera del mes que se está viendo: sin este aviso la
                // lista no cambia y parece que la operación no se registró.
                const [savedYear, savedMonth] = optimisticRows[0].transaction_date.split('-').map(Number)
                toast.success(`✅ Guardada en ${MONTHS_ES[savedMonth - 1]} ${savedYear}`, {
                    description: 'Cambiá el período para verla.',
                })
            } else {
                toast.success(isInstallment && installmentsCount > 1
                    ? `✅ ${installmentsCount} cuotas guardadas`
                    : "✅ Operación guardada")
            }
            const res = await getTransactions(monthNum, yearNum)
            if (res.data) setTransactions(res.data)
        })
    }

    function handleEdit(formData: FormData) {
        if (!editTx) return

        const previousTransactions = [...transactions]
        const optimisticTx: TxRow = {
            ...editTx,
            description: formData.get('description') as string,
            amount: Number(formData.get('amount')),
            category: formData.get('category') as string,
            transaction_type: formData.get('transaction_type') as string,
            transaction_date: (formData.get('date') as string) || editTx.transaction_date,
            card_id: (formData.get('card_id') as string) === 'none' ? null : (formData.get('card_id') as string),
        }

        // Si la edición mueve la operación a otro mes, sale de la lista en vez de
        // quedar visible bajo un período al que ya no pertenece.
        const stillVisible = isInMonth(optimisticTx.transaction_date, monthNum, yearNum)
        setTransactions((prev: TxRow[]) => stillVisible
            ? prev.map((t: TxRow) => t.id === editTx.id ? optimisticTx : t)
            : prev.filter((t: TxRow) => t.id !== editTx.id))
        setEditTx(null)

        startTransition(async () => {
            const result = await updateTransaction(editTx.id, formData)
            if (result.error) {
                setTransactions(previousTransactions)
                setError(result.error)
                toast.error("⚠ No pudimos guardar la operación. Probá de nuevo.")
                setEditTx(editTx)
                return
            }
            setError(null)
            if (stillVisible) {
                toast.success("✅ Operación guardada")
            } else {
                const [movedYear, movedMonth] = optimisticTx.transaction_date.split('-').map(Number)
                toast.success(`✅ Movida a ${MONTHS_ES[movedMonth - 1]} ${movedYear}`, {
                    description: 'Cambiá el período para verla.',
                })
            }
            const res = await getTransactions(monthNum, yearNum)
            if (res.data) setTransactions(res.data)
        })
    }

    function handleDelete(id: string) {
        const previousTransactions = [...transactions]
        setTransactions((prev: TxRow[]) => prev.filter((t: TxRow) => t.id !== id))
        setDeleteTx(null)

        startTransition(async () => {
            const result = await deleteTransaction(id)
            if (result.error) {
                setTransactions(previousTransactions)
                toast.error("⚠ No pudimos eliminar la operación. Probá de nuevo.")
                return
            }
            toast.success("✅ Operación eliminada")
            const res = await getTransactions(monthNum, yearNum)
            if (res.data) setTransactions(res.data)
        })
    }

    function handleDeleteGroup(groupId: string, totalCuotas: number | null) {
        const previousTransactions = [...transactions]
        setTransactions((prev: TxRow[]) => prev.filter((t: TxRow) => t.installment_group_id !== groupId))
        setDeleteTx(null)

        startTransition(async () => {
            const result = await deleteInstallmentGroup(groupId)
            if (result.error) {
                setTransactions(previousTransactions)
                toast.error("⚠ No pudimos eliminar el plan de cuotas. Probá de nuevo.")
                return
            }
            toast.success(`✅ Plan de ${totalCuotas ?? ''} cuotas eliminado`)
            const res = await getTransactions(monthNum, yearNum)
            if (res.data) setTransactions(res.data)
        })
    }

    const handleCardCreated = useCallback((card: CardRow) => {
        setCards((prev) => [...prev, card].sort((a, b) => a.name.localeCompare(b.name)))
    }, [])

    // Reset page when filters change — intentional side effect
    // eslint-disable-next-line react-hooks/set-state-in-effect
    useEffect(() => { setCurrentPage(1) }, [searchQuery, filterType])

    const cardById = useMemo(() => new Map(cards.map(c => [c.id, c])), [cards])

    const cardName = useCallback((cardId: string | null) => {
        if (!cardId) return null
        return cardById.get(cardId)?.name ?? null
    }, [cardById])

    function handleSort(key: SortKey) {
        setSortConfig(prev => {
            if (prev.key !== key) return { key, direction: 'asc' }
            if (prev.direction === 'asc') return { key, direction: 'desc' }
            return { key: 'fecha', direction: 'desc' }
        })
    }

    const sortedTransactions = useMemo(() => {
        const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
        const q = norm(searchQuery.trim())
        const filtered = transactions.filter((t: TxRow) => {
            if (filterType !== 'all' && t.transaction_type !== filterType) return false
            if (!q) return true
            return (
                (t.description ? norm(t.description).includes(q) : false) ||
                (t.category ? norm(t.category).includes(q) : false)
            )
        })
        return filtered.sort((a: TxRow, b: TxRow) => {
            const { key, direction } = sortConfig
            const dir = direction === 'asc' ? 1 : -1
            if (key === 'fecha') {
                // YYYY-MM-DD ordena bien como string: evita parsear a Date por fila
                return a.transaction_date.localeCompare(b.transaction_date) * dir
            }
            if (key === 'categoria') {
                const ca = a.category ?? ''
                const cb = b.category ?? ''
                return ca.localeCompare(cb) * dir
            }
            if (key === 'tarjeta') {
                const ca = cardName(a.card_id) ?? ''
                const cb = cardName(b.card_id) ?? ''
                return ca.localeCompare(cb) * dir
            }
            if (key === 'tipo') {
                const ta = a.transaction_type ?? ''
                const tb = b.transaction_type ?? ''
                return ta.localeCompare(tb) * dir
            }
            if (key === 'monto') {
                return (a.amount - b.amount) * dir
            }
            return 0
        })
    }, [transactions, sortConfig, cardName, searchQuery, filterType])

    const renderSortArrow = (key: SortKey) => {
        if (sortConfig.key !== key) return null
        return sortConfig.direction === 'asc' ? <ArrowUp className="inline ml-1 h-3 w-3" aria-hidden="true" /> : <ArrowDown className="inline ml-1 h-3 w-3" aria-hidden="true" />
    }

    function exportToCSV() {
        if (sortedTransactions.length === 0) {
            toast.error("⚠ No hay datos para exportar")
            return
        }

        const headers = ["Fecha", "Descripción", "Categoría", "Tarjeta", "Tipo", "Monto", "Cuota"]
        const csvRows = [headers.join(",")]

        sortedTransactions.forEach((tx: TxRow) => {
            const fecha = formatDate(tx.transaction_date)
            const desc = tx.description || "—"
            const cat = tx.category || "—"
            const tarjeta = cardName(tx.card_id) || (tx.card_id ? "Eliminada" : "—")
            const tipo = tx.transaction_type === 'income' ? 'Ingreso' : 'Gasto'
            const monto = tx.amount
            const cuota = formatCuota(tx.cuota_actual, tx.total_cuotas) || "—"
            csvRows.push([fecha, desc, cat, tarjeta, tipo, monto, cuota].map(csvCell).join(","))
        })

        const csvString = csvRows.join("\n")
        const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" })
        const link = document.createElement("a")
        const url = URL.createObjectURL(blob)
        link.setAttribute("href", url)
        // El archivo lleva el período: exportar varios meses no pisa el anterior
        // ni deja dudas sobre a qué mes corresponde cada CSV.
        link.setAttribute("download", `operaciones_cuentalimpia_${year}-${String(monthNum).padStart(2, '0')}.csv`)
        link.style.visibility = "hidden"
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)

        toast.success("✅ Exportado a CSV")
    }

    const cardChartData = useMemo(() => {
        const cardExpensesTable = transactions.filter((t: TxRow) => t.transaction_type === 'expense' && t.card_id !== null)
        const cardGrouped = cardExpensesTable.reduce((acc: Record<string, { amount: number, color: string }>, t: TxRow) => {
            const c = t.card_id ? cardById.get(t.card_id) : undefined
            const cName = c?.name || 'Eliminada'
            const cColor = c?.color || CHART_COLORS_HEX[0]
            if (!acc[cName]) acc[cName] = { amount: 0, color: cColor }
            acc[cName].amount += t.amount
            return acc
        }, {} as Record<string, { amount: number, color: string }>)
        return Object.entries(cardGrouped).map(([name, data]) => ({ name, amount: data.amount, color: data.color }))
    }, [transactions, cardById])

    const totalPages = Math.ceil(sortedTransactions.length / ITEMS_PER_PAGE)
    const paginatedTransactions = sortedTransactions.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE)

    return (
        <div className="cl-animate-enter min-h-screen p-4 sm:p-6 lg:p-8">
            {/* Header */}
            <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground lg:text-3xl">
                        Ingresos & Egresos
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Lo que entró y salió este mes
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Select value={month} onValueChange={setMonth} disabled={isLoadingTransactions}>
                        <SelectTrigger className="w-36 text-sm">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {MONTHS_ES.map((m, i) => <SelectItem key={i} value={String(i + 1)}>{m}</SelectItem>)}
                        </SelectContent>
                    </Select>
                    <Select value={year} onValueChange={setYear} disabled={isLoadingTransactions}>
                        <SelectTrigger className="w-24 text-sm">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {years.map(y => <SelectItem key={y} value={y}>{y}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {/* Acciones principales: arriba del banner para que "Nueva operación"
                no quede bajo el scroll en meses con recurrentes/presupuestos */}
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:justify-end">
                <Button variant="outline" onClick={() => setCsvOpen(true)} className="cl-press gap-2">
                    <Upload className="h-4 w-4" aria-hidden="true" /> Importar CSV
                </Button>
                <Button variant="outline" onClick={exportToCSV} className="cl-press gap-2">
                    <Download className="h-4 w-4" aria-hidden="true" /> Exportar CSV
                </Button>
                <Dialog open={addOpen} onOpenChange={(o) => { setAddOpen(o); if (o) setError(null) }}>
                    <DialogTrigger asChild>
                        <Button className="cl-press gap-2 font-semibold">
                            <Plus className="h-4 w-4" aria-hidden="true" /> Nueva operación
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
                        <DialogHeader>
                            <DialogTitle>Nueva operación</DialogTitle>
                            <DialogDescription>Registrá un ingreso o gasto.</DialogDescription>
                        </DialogHeader>
                        {error && <div className="rounded-lg border border-expense/20 bg-expense-subtle p-3 text-center text-sm text-expense">{error}</div>}
                        <TxForm onSubmit={handleAdd} isPending={isPending} onCancel={() => setAddOpen(false)} cards={cards} onTypeChange={fetchCategoriesForType} dynamicCats={dynamicCats} onCardCreated={handleCardCreated} />
                    </DialogContent>
                </Dialog>
            </div>

            {/* KPI Cards */}
            {isLoadingTransactions ? (
                <div className="mb-6 grid gap-4 sm:grid-cols-3">
                    {Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="rounded-xl border border-border bg-card p-5">
                            <div className="mb-3 flex items-center justify-between">
                                <Skeleton className="h-4 w-28" />
                                <Skeleton className="h-8 w-8 rounded-lg" />
                            </div>
                            <Skeleton className="h-7 w-32" />
                        </div>
                    ))}
                </div>
            ) : (
                <div className="cl-stagger mb-6 grid gap-4 sm:grid-cols-3">
                    <KpiCard title="Ingresos del mes" icon={ArrowUpRight} tone="income">
                        <Amount value={totalIncome} kind="income" />
                    </KpiCard>
                    <KpiCard title="Gastos del mes" icon={ArrowDownRight} tone="expense">
                        <Amount value={totalExpense} kind="expense" />
                    </KpiCard>
                    <KpiCard title="Balance" icon={Wallet} tone={balance >= 0 ? 'income' : 'expense'}>
                        <Amount value={balance} kind={balance >= 0 ? 'income' : 'expense'} showIcon={false} />
                    </KpiCard>
                </div>
            )}

            {/* Banner recurrentes pendientes */}
            <RecurringBanner
                recurring={recurring}
                applied={recurringApplied}
                month={monthNum}
                year={yearNum}
                onApplied={(appliedRow, txRow) => {
                    setRecurringApplied(prev => [...prev, appliedRow])
                    setTransactions(prev => [txRow, ...prev])
                }}
                onConfirmed={(recurringId, transactionId) => {
                    // Reemplazar los ids temporales por los reales: sin esto,
                    // editar/eliminar la fila recién aplicada manda un uuid inválido al server
                    setTransactions(prev => prev.map(t => t.id === `temp-tx-${recurringId}` ? { ...t, id: transactionId } : t))
                    setRecurringApplied(prev => prev.map(a => a.id === `temp-applied-${recurringId}` ? { ...a, transaction_id: transactionId } : a))
                }}
                onRevert={(recurringId) => {
                    setRecurringApplied(prev => prev.filter(a => a.id !== `temp-applied-${recurringId}`))
                    setTransactions(prev => prev.filter(t => t.id !== `temp-tx-${recurringId}`))
                }}
            />

            {/* Budget progress section */}
            <BudgetSection budgets={initialBudgets} transactions={transactions} />

            {isLoadingTransactions ? (
                <div className="rounded-xl border border-border bg-card">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <div
                            key={i}
                            className="grid grid-cols-[40px_1fr_auto] items-center gap-4 border-b border-border p-3 last:border-0"
                        >
                            <Skeleton className="h-10 w-10 rounded-xl" />
                            <div>
                                <Skeleton className="mb-1.5 h-4 w-48" />
                                <Skeleton className="h-3 w-32" />
                            </div>
                            <Skeleton className="h-5 w-20" />
                        </div>
                    ))}
                </div>
            ) : (
                <>
                    {/* Search + type filter */}
                    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                            <Input
                                placeholder="Buscar por descripción o categoría..."
                                aria-label="Buscar operaciones por descripción o categoría"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-9 pr-9"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    className="absolute right-1 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center text-muted-foreground hover:text-foreground"
                                    aria-label="Limpiar búsqueda"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            )}
                        </div>
                        <div className="flex gap-2">
                            {(['all', 'income', 'expense'] as const).map((t) => (
                                <Button
                                    key={t}
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    aria-pressed={t === filterType}
                                    onClick={() => setFilterType(t)}
                                    className={cn(
                                        t === filterType && t === 'all' && 'border-primary/40 bg-primary-subtle text-primary',
                                        t === filterType && t === 'income' && 'border-income/40 bg-income-subtle text-income',
                                        t === filterType && t === 'expense' && 'border-expense/40 bg-expense-subtle text-expense',
                                    )}
                                >
                                    {t === 'all' ? 'Todos' : t === 'income' ? 'Ingresos' : 'Gastos'}
                                </Button>
                            ))}
                        </div>
                    </div>

                    {/* Edit Dialog */}
                    <Dialog open={!!editTx} onOpenChange={o => !o && setEditTx(null)}>
                        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
                            <DialogHeader>
                                <DialogTitle>Editar operación</DialogTitle>
                                <DialogDescription>Modificá los datos de la operación.</DialogDescription>
                            </DialogHeader>
                            {error && <div className="rounded-lg border border-expense/20 bg-expense-subtle p-3 text-center text-sm text-expense">{error}</div>}
                            {editTx && <TxForm onSubmit={handleEdit} isPending={isPending} onCancel={() => setEditTx(null)} cards={cards} defaults={editTx} onTypeChange={fetchCategoriesForType} dynamicCats={dynamicCats} onCardCreated={handleCardCreated} />}
                        </DialogContent>
                    </Dialog>

                    {/* Delete confirmation */}
                    <Dialog open={!!deleteTx} onOpenChange={o => !o && setDeleteTx(null)}>
                        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
                            {deleteTx?.installment_group_id && (deleteTx?.total_cuotas ?? 0) > 1 ? (
                                <>
                                    <DialogHeader>
                                        <DialogTitle>¿Eliminar el plan de cuotas?</DialogTitle>
                                        <DialogDescription>
                                            «{deleteTx.description ?? 'Este gasto'}» tiene {deleteTx.total_cuotas} cuotas vinculadas. Si eliminás el plan, se van a borrar <span className="font-semibold text-foreground">las {deleteTx.total_cuotas}</span>, sin importar el mes en el que estén. Esta acción no se puede deshacer.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <DialogFooter className="flex-col gap-2 pt-2 sm:flex-col">
                                        <Button
                                            type="button"
                                            variant="destructive"
                                            className="w-full"
                                            disabled={isPending}
                                            onClick={() => deleteTx.installment_group_id && handleDeleteGroup(deleteTx.installment_group_id, deleteTx.total_cuotas)}
                                        >
                                            <Trash2 className="h-4 w-4" aria-hidden="true" /> Eliminar las {deleteTx.total_cuotas} cuotas
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="w-full"
                                            disabled={isPending}
                                            onClick={() => handleDelete(deleteTx.id)}
                                        >
                                            Eliminar solo esta cuota ({deleteTx.cuota_actual} de {deleteTx.total_cuotas})
                                        </Button>
                                        <Button type="button" variant="ghost" className="w-full" onClick={() => setDeleteTx(null)}>Cancelar</Button>
                                    </DialogFooter>
                                </>
                            ) : (
                                <>
                                    <DialogHeader>
                                        <DialogTitle>{deleteTx?.transaction_type === 'income' ? '¿Eliminar este ingreso?' : '¿Eliminar este gasto?'}</DialogTitle>
                                        <DialogDescription>Esta acción no se puede deshacer.</DialogDescription>
                                    </DialogHeader>
                                    <DialogFooter className="pt-2">
                                        <Button type="button" variant="outline" onClick={() => setDeleteTx(null)}>Cancelar</Button>
                                        <Button type="button" variant="destructive" disabled={isPending} onClick={() => deleteTx && handleDelete(deleteTx.id)}>
                                            <Trash2 className="h-4 w-4" aria-hidden="true" /> Eliminar
                                        </Button>
                                    </DialogFooter>
                                </>
                            )}
                        </DialogContent>
                    </Dialog>

                    {/* Table */}
                    {sortedTransactions.length === 0 ? (
                        <EmptyState
                            icon={Inbox}
                            title={transactions.length === 0 ? 'Sin operaciones todavía' : 'Sin resultados'}
                            description={
                                transactions.length === 0
                                    ? 'Registrá tu primer ingreso o gasto y empezá a ver a dónde va tu plata.'
                                    : 'Probá con otra búsqueda o cambiá los filtros.'
                            }
                            action={
                                transactions.length === 0 ? (
                                    <Button className="gap-2 font-semibold" onClick={() => setAddOpen(true)}>
                                        <Plus className="h-4 w-4" /> Nueva operación
                                    </Button>
                                ) : (
                                    <Button variant="outline" onClick={() => { setSearchQuery(''); setFilterType('all') }}>
                                        Limpiar filtros
                                    </Button>
                                )
                            }
                        />
                    ) : (
                        <Card>
                            <CardContent className="p-0">
                                <div className="overflow-x-auto">
                                <Table className="min-w-[700px]">
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="p-0 text-muted-foreground">
                                                <button type="button" className="flex h-11 w-full cursor-pointer items-center gap-1 px-2 transition-colors hover:bg-muted" onClick={() => handleSort('fecha')}>
                                                    Fecha {renderSortArrow('fecha')}
                                                </button>
                                            </TableHead>
                                            <TableHead className="text-muted-foreground">Descripción</TableHead>
                                            <TableHead className="p-0 text-muted-foreground">
                                                <button type="button" className="flex h-11 w-full cursor-pointer items-center gap-1 px-2 transition-colors hover:bg-muted" onClick={() => handleSort('categoria')}>
                                                    Categoría {renderSortArrow('categoria')}
                                                </button>
                                            </TableHead>
                                            <TableHead className="p-0 text-muted-foreground">
                                                <button type="button" className="flex h-11 w-full cursor-pointer items-center gap-1 px-2 transition-colors hover:bg-muted" onClick={() => handleSort('tarjeta')}>
                                                    Tarjeta {renderSortArrow('tarjeta')}
                                                </button>
                                            </TableHead>
                                            <TableHead className="p-0 text-muted-foreground">
                                                <button type="button" className="flex h-11 w-full cursor-pointer items-center gap-1 px-2 transition-colors hover:bg-muted" onClick={() => handleSort('tipo')}>
                                                    Tipo {renderSortArrow('tipo')}
                                                </button>
                                            </TableHead>
                                            <TableHead className="p-0 text-muted-foreground">
                                                <button type="button" className="flex h-11 w-full cursor-pointer items-center justify-end gap-1 px-2 transition-colors hover:bg-muted" onClick={() => handleSort('monto')}>
                                                    Monto {renderSortArrow('monto')}
                                                </button>
                                            </TableHead>
                                            <TableHead className="w-20 text-muted-foreground"><span className="sr-only">Acciones</span></TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody className="cl-stagger-fade">
                                        {paginatedTransactions.map((tx: TxRow) => {
                                            const isIncome = tx.transaction_type === 'income'
                                            const linkedCard = cardName(tx.card_id)
                                            return (
                                                <TableRow key={tx.id} className="hover:bg-muted/50">
                                                    <TableCell className="text-muted-foreground">{formatDate(tx.transaction_date)}</TableCell>
                                                    <TableCell className="font-medium text-foreground">
                                                        <span>{tx.description ?? '—'}</span>
                                                        {formatCuota(tx.cuota_actual, tx.total_cuotas) && (
                                                            <Badge variant="pending" className="ml-2">{formatCuota(tx.cuota_actual, tx.total_cuotas)}</Badge>
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        {tx.category ? (
                                                            <Badge variant="neutral">{tx.category}</Badge>
                                                        ) : '—'}
                                                    </TableCell>
                                                    <TableCell>
                                                        {linkedCard ? (
                                                            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                                                <CreditCard className="h-3 w-3" aria-hidden="true" /> {linkedCard}
                                                            </span>
                                                        ) : tx.card_id ? (
                                                            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                                                <CreditCard className="h-3 w-3" aria-hidden="true" /> Eliminada
                                                            </span>
                                                        ) : <span className="text-muted-foreground">—</span>}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant={isIncome ? 'income' : 'expense'}>
                                                            {isIncome
                                                                ? <><ArrowUpRight className="h-3 w-3" /> Ingreso</>
                                                                : <><ArrowDownRight className="h-3 w-3" /> Gasto</>}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <Amount
                                                            value={tx.amount}
                                                            kind={isIncome ? 'income' : 'expense'}
                                                            showIcon={false}
                                                            className="justify-end text-sm font-semibold"
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="flex gap-1">
                                                            <Button variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground hover:text-info" aria-label={`Editar operación: ${tx.description ?? formatDate(tx.transaction_date)}`} onClick={() => { setError(null); fetchCategoriesForType(tx.transaction_type ?? 'expense'); setEditTx(tx) }}>
                                                                <Pencil className="h-4 w-4" aria-hidden="true" />
                                                            </Button>
                                                            <Button variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground hover:text-expense" aria-label={`Eliminar operación: ${tx.description ?? formatDate(tx.transaction_date)}`} disabled={isPending} onClick={() => setDeleteTx(tx)}>
                                                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                                                            </Button>
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            )
                                        })}
                                    </TableBody>
                                </Table>
                                </div>
                            </CardContent>
                        </Card>
                    )}
                </>
            )}

            {/* Pagination Controls */}
            {totalPages > 1 && (
                <div className="mt-4 flex flex-col items-center justify-between gap-4 text-sm text-muted-foreground sm:flex-row">
                    <p>
                        Mostrando {((currentPage - 1) * ITEMS_PER_PAGE) + 1} a {Math.min(currentPage * ITEMS_PER_PAGE, sortedTransactions.length)} de {sortedTransactions.length} operaciones
                    </p>
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={currentPage === 1}
                            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                        >
                            Anterior
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={currentPage === totalPages}
                            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                        >
                            Siguiente
                        </Button>
                    </div>
                </div>
            )}

            {/* CSV Import Dialog */}
            <CsvImportDialog
                open={csvOpen}
                onOpenChange={setCsvOpen}
                categories={[...expenseCategories, ...incomeCategories]}
                onImported={async () => {
                    const res = await getTransactions(monthNum, yearNum)
                    if (res.data) setTransactions(res.data)
                }}
            />

            {/* Expenses By Card Chart */}
            {cards.length > 0 && (
                <div className="mt-8">
                    <h2 className="mb-4 text-xl font-bold text-foreground">Gastos por tarjeta</h2>
                    {cardChartData.length === 0 ? (
                        <EmptyState
                            icon={CreditCard}
                            title="Sin gastos con tarjeta este mes"
                            description="Cuando registrés un gasto asociado a una tarjeta, acá vas a ver el desglose."
                        />
                    ) : (
                        <Card className="p-4 sm:p-6">
                            <div className="h-[260px] sm:h-[300px] w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={cardChartData} margin={{ top: 10, right: 10, left: 10, bottom: 20 }}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartColors.border} opacity={0.3} />
                                        <XAxis
                                            dataKey="name"
                                            axisLine={false}
                                            tickLine={false}
                                            tick={{ fill: chartColors.mutedFg, fontSize: 12 }}
                                            dy={10}
                                        />
                                        <YAxis
                                            axisLine={false}
                                            tickLine={false}
                                            tick={{ fill: chartColors.mutedFg, fontSize: 12 }}
                                            tickFormatter={(value) => `$${value.toLocaleString('es-AR')}`}
                                        />
                                        <Tooltip
                                            cursor={{ fill: 'transparent' }}
                                            contentStyle={{ backgroundColor: 'var(--popover)', border: `1px solid ${chartColors.border}`, borderRadius: '10px', color: 'var(--popover-foreground)' }}
                                            itemStyle={{ color: 'var(--expense)', fontWeight: 'bold' }}
                                            formatter={(value: number = 0) => [formatARS(value), 'Total gastado']}
                                            labelStyle={{ color: chartColors.mutedFg, marginBottom: '4px' }}
                                        />
                                        <Bar dataKey="amount" radius={[6, 6, 0, 0]} maxBarSize={40} isAnimationActive={!prefersReducedMotion}>
                                            {cardChartData.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={entry.color || CHART_COLORS_HEX[0]} />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </Card>
                    )}
                </div>
            )}
        </div>
    )
}

// ==================== RECURRING BANNER ====================

function RecurringBanner({
    recurring,
    applied,
    month,
    year,
    onApplied,
    onConfirmed,
    onRevert,
}: {
    recurring: RecurringRow[]
    applied: RecurringAppliedRow[]
    month: number
    year: number
    onApplied: (appliedRow: RecurringAppliedRow, txRow: TxRow) => void
    onConfirmed: (recurringId: string, transactionId: string) => void
    onRevert: (recurringId: string) => void
}) {
    const [isPending, startTransition] = useTransition()
    const [loadingId, setLoadingId] = useState<string | null>(null)
    const [loadingAll, setLoadingAll] = useState(false)

    // Comparar contra el período visible: una aplicada en julio no cuenta para agosto
    const pending = recurring.filter(
        r => r.is_active && !applied.some(
            a => a.recurring_id === r.id && a.applied_month === month && a.applied_year === year
        )
    )

    if (pending.length === 0) return null

    // Misma fecha que calcula applyRecurring en el server: el día se clampea al
    // último del mes visible (un débito el 31 en febrero cae el 28, no en marzo).
    function buildOptimistic(r: RecurringRow): { tx: TxRow; applied: RecurringAppliedRow } {
        const tempTxId = `temp-tx-${r.id}`
        const day = Math.min(r.day_of_month, daysInMonth(year, month))
        const mm = String(month).padStart(2, '0')
        const dd = String(day).padStart(2, '0')
        return {
            tx: {
                id: tempTxId,
                description: r.description,
                amount: r.amount,
                category: r.category,
                transaction_type: r.transaction_type,
                transaction_date: `${year}-${mm}-${dd}`,
                card_id: r.card_id,
                cuota_actual: null,
                total_cuotas: null,
                installment_group_id: null,
            },
            applied: {
                id: `temp-applied-${r.id}`,
                recurring_id: r.id,
                applied_month: month,
                applied_year: year,
                transaction_id: tempTxId,
            },
        }
    }

    function handleApplyOne(r: RecurringRow) {
        const { tx: optimisticTx, applied: optimisticApplied } = buildOptimistic(r)
        onApplied(optimisticApplied, optimisticTx)
        setLoadingId(r.id)

        startTransition(async () => {
            const result = await applyRecurring(r.id, month, year)
            setLoadingId(null)
            if (result.error) {
                onRevert(r.id)
                toast.error('⚠ No pudimos aplicar la recurrente. Probá de nuevo.', { description: result.error })
            } else {
                if (result.transaction_id) onConfirmed(r.id, result.transaction_id)
                toast.success(`✅ Aplicada: ${r.description}`)
            }
        })
    }

    function handleApplyAll() {
        pending.forEach(r => {
            const { tx, applied: ap } = buildOptimistic(r)
            onApplied(ap, tx)
        })
        setLoadingAll(true)

        startTransition(async () => {
            const result = await applyAllPendingRecurring(pending.map(r => r.id), month, year)
            setLoadingAll(false)
            // Revertir solo las fallidas: las exitosas ya están en la DB
            for (const item of result.results ?? []) {
                if (item.error) onRevert(item.id)
                else if (item.transaction_id) onConfirmed(item.id, item.transaction_id)
            }
            if (result.error) {
                toast.error('⚠ Algunas recurrentes no pudieron aplicarse.', { description: result.error })
            } else {
                toast.success(`✅ ${pending.length} recurrente${pending.length !== 1 ? 's' : ''} aplicada${pending.length !== 1 ? 's' : ''}`)
            }
        })
    }

    return (
        <div
            className="cl-animate-enter mb-6 rounded-xl border border-pending/40 bg-pending-subtle p-4"
            role="region"
            aria-label="Operaciones recurrentes pendientes"
        >
            <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                    <RefreshCw className="h-4 w-4 shrink-0 text-pending" aria-hidden="true" />
                    <span className="text-sm font-semibold text-foreground">
                        {pending.length} operaci{pending.length !== 1 ? 'ones' : 'ón'} recurrente{pending.length !== 1 ? 's' : ''} pendiente{pending.length !== 1 ? 's' : ''} para {MONTHS_ES[month - 1]} {year}
                    </span>
                </div>
                <Button
                    size="sm"
                    disabled={isPending || loadingAll}
                    onClick={handleApplyAll}
                    className="shrink-0 gap-2"
                >
                    {loadingAll ? <><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Aplicando...</> : 'Aplicar todas'}
                </Button>
            </div>
            <ul className="space-y-2">
                {pending.map((r) => (
                    <li
                        key={r.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-pending/20 bg-background/60 px-3 py-2"
                    >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                            <div className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-foreground">{r.description}</span>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                    <Amount
                                        value={r.amount}
                                        kind={r.transaction_type === 'income' ? 'income' : 'expense'}
                                        showIcon={false}
                                        className="text-xs font-semibold"
                                    />
                                    <Badge variant={r.transaction_type === 'income' ? 'income' : 'expense'} className="text-xs">
                                        {r.transaction_type === 'income'
                                            ? <><ArrowUpRight className="h-3 w-3" aria-hidden="true" /> Ingreso</>
                                            : <><ArrowDownRight className="h-3 w-3" aria-hidden="true" /> Gasto</>
                                        }
                                    </Badge>
                                    <Badge variant="pending" className="text-xs">Día {r.day_of_month}</Badge>
                                    {r.cards?.name && (
                                        <Badge variant="neutral" className="text-xs">{r.cards.name}</Badge>
                                    )}
                                </div>
                            </div>
                        </div>
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={isPending || loadingId === r.id}
                            onClick={() => handleApplyOne(r)}
                            aria-label={`Aplicar ${r.description}`}
                            className="shrink-0 gap-1.5 border-pending/30 text-pending hover:bg-pending-subtle"
                        >
                            {loadingId === r.id ? (
                                <>
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                    <span>Aplicando...</span>
                                </>
                            ) : (
                                <>Aplicar</>
                            )}
                        </Button>
                    </li>
                ))}
            </ul>
        </div>
    )
}

// ==================== BUDGET SECTION ====================

function BudgetSection({ budgets, transactions }: { budgets: BudgetRow[]; transactions: TxRow[] }) {
    if (budgets.length === 0) return null

    const budgetItems = budgets
        .map((b) => {
            const spent = transactions
                .filter((t) => t.transaction_type === 'expense' && t.category === b.category_name)
                .reduce((sum, t) => sum + t.amount, 0)
            const pct = b.monthly_amount > 0 ? (spent / b.monthly_amount) * 100 : 0
            return { ...b, spent, pct }
        })
        .sort((a, b) => {
            // Primero las que superaron, luego por % descendente
            if (a.pct >= 100 && b.pct < 100) return -1
            if (b.pct >= 100 && a.pct < 100) return 1
            return b.pct - a.pct
        })

    return (
        <div className="mb-6">
            <h2 className="mb-3 text-lg font-semibold text-foreground">Presupuesto del mes</h2>
            <div className="grid gap-3 sm:grid-cols-2">
                {budgetItems.map((b) => {
                    const clampedPct = Math.min(b.pct, 100)
                    const barColor =
                        b.pct >= 100
                            ? 'bg-expense'
                            : b.pct >= 75
                                ? 'bg-pending'
                                : 'bg-info'

                    return (
                        <Card key={b.id}>
                            <CardContent className="py-3 px-4">
                                <div className="mb-2 flex items-center justify-between gap-2">
                                    <span className="min-w-0 truncate text-sm font-medium text-foreground">{b.category_name}</span>
                                    <span className="shrink-0 text-xs text-muted-foreground">
                                        <span className="tabular-nums">{Math.round(b.pct)}%</span> del presupuesto
                                    </span>
                                </div>
                                <div className="mb-1.5 h-2 w-full overflow-hidden rounded-full bg-secondary">
                                    <div
                                        className={cn('cl-progress-fill h-full rounded-full', barColor)}
                                        style={{ width: `${clampedPct}%` }}
                                        role="progressbar"
                                        aria-valuenow={Math.round(b.pct)}
                                        aria-valuemin={0}
                                        aria-valuemax={100}
                                        aria-label={`Progreso de presupuesto de ${b.category_name}`}
                                    />
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs text-muted-foreground">
                                        {formatARS(b.spent)} gastado
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        de {formatARS(b.monthly_amount)}
                                    </span>
                                </div>
                            </CardContent>
                        </Card>
                    )
                })}
            </div>
        </div>
    )
}

// ==================== TRANSACTION FORM ====================

function TxForm({ onSubmit, isPending, onCancel, cards, defaults, onTypeChange, dynamicCats, onCardCreated }: {
    onSubmit: (fd: FormData) => void; isPending: boolean; onCancel: () => void;
    cards: CardRow[]; defaults?: TxRow;
    onTypeChange: (type: string) => void; dynamicCats: CatRow[]
    onCardCreated: (card: CardRow) => void
}) {
    const [txType, setTxType] = useState(defaults?.transaction_type ?? 'expense')
    const [category, setCategory] = useState(defaults?.category ?? '')
    const [cardId, setCardId] = useState(defaults?.card_id ?? 'none')
    const [isInstallment, setIsInstallment] = useState(false)
    const [installmentsCount, setInstallmentsCount] = useState(2)
    const [newCardOpen, setNewCardOpen] = useState(false)
    const [newCardType, setNewCardType] = useState('Crédito')
    const [isCreatingCard, startCardTransition] = useTransition()

    useEffect(() => { onTypeChange(txType) }, [txType, onTypeChange])

    function handleCreateCard(fd: FormData) {
        const name = (fd.get('card-name') as string)?.trim()
        const color = (fd.get('card-color') as string) || null
        if (!name) return
        startCardTransition(async () => {
            const formData = new FormData()
            formData.set('name', name)
            formData.set('card_type', newCardType)
            if (color) formData.set('color', color)
            const result = await createCard(formData)
            if (result.error || !result.card) {
                toast.error('⚠ No pudimos crear la tarjeta.')
                return
            }
            onCardCreated(result.card)
            setCardId(result.card.id)
            setNewCardOpen(false)
            toast.success('✅ Tarjeta creada')
        })
    }

    return (
        <>
            <form action={(fd) => {
                fd.set('transaction_type', txType)
                fd.set('category', category)
                if (cardId !== 'none') fd.set('card_id', cardId)
                fd.set('isInstallment', String(isInstallment))
                fd.set('installmentsCount', String(installmentsCount))
                onSubmit(fd)
            }} className="space-y-4">
                <div className="space-y-2">
                    <Label htmlFor="tx-description">Descripción</Label>
                    <Input id="tx-description" name="description" placeholder="Ej: Compra en Carrefour" required defaultValue={defaults?.description ?? ''} />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                        <Label htmlFor="tx-amount">Monto</Label>
                        <Input id="tx-amount" name="amount" type="number" step="0.01" min="0" placeholder="0.00" required defaultValue={defaults?.amount ?? ''} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="tx-date">Fecha</Label>
                        <Input id="tx-date" name="date" type="date" required defaultValue={defaults?.transaction_date ?? todayLocal()} className="dark:[color-scheme:dark]" />
                    </div>
                </div>

                {/* Fix 1: badge de cuota en modo edición */}
                {defaults?.total_cuotas && (
                    <div className="flex items-center gap-2 rounded-lg border border-pending/20 bg-pending-subtle px-3 py-2 text-sm">
                        <Badge variant="pending">Cuota {defaults.cuota_actual} de {defaults.total_cuotas}</Badge>
                        <span className="text-muted-foreground">Editás solo esta cuota.</span>
                    </div>
                )}

                <div className="space-y-2">
                    <Label id="tx-type-label">Tipo</Label>
                    <div role="group" aria-labelledby="tx-type-label" className="flex gap-2">
                        <Button type="button" variant="outline" onClick={() => setTxType('expense')}
                            className={cn('flex-1', txType === 'expense' && 'border-expense/40 bg-expense-subtle text-expense hover:bg-expense-subtle')}>
                            Gasto
                        </Button>
                        <Button type="button" variant="outline" onClick={() => setTxType('income')}
                            className={cn('flex-1', txType === 'income' && 'border-income/40 bg-income-subtle text-income hover:bg-income-subtle')}>
                            Ingreso
                        </Button>
                    </div>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="tx-category">Categoría</Label>
                    <Select value={category} onValueChange={setCategory}>
                        <SelectTrigger id="tx-category"><SelectValue placeholder="Seleccionar categoría" /></SelectTrigger>
                        <SelectContent>
                            {dynamicCats.length > 0
                                ? dynamicCats.map(c => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)
                                : <SelectItem value="__no_categories__" disabled className="text-muted-foreground">Sin categorías — creá una en Configuración</SelectItem>
                            }
                        </SelectContent>
                    </Select>
                </div>

                {/* Fix 2: tarjeta con opción de crear inline */}
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <Label htmlFor="tx-card">Tarjeta (opcional)</Label>
                        <button
                            type="button"
                            onClick={() => setNewCardOpen(true)}
                            className="min-h-[44px] px-1 text-xs text-primary hover:underline"
                        >
                            + Nueva tarjeta
                        </button>
                    </div>
                    <Select value={cardId} onValueChange={setCardId}>
                        <SelectTrigger id="tx-card"><SelectValue placeholder="Sin tarjeta" /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="none">Sin tarjeta</SelectItem>
                            {cards.map(c => <SelectItem key={c.id} value={c.id}>{c.name} ({c.card_type})</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>

                {txType === 'expense' && !defaults && (
                    <div className="space-y-3 rounded-lg border border-border bg-secondary p-4">
                        <div className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                id="isInstallment"
                                checked={isInstallment}
                                onChange={(e) => setIsInstallment(e.target.checked)}
                                className="h-4 w-4 rounded border-border text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50"
                            />
                            <Label htmlFor="isInstallment" className="cursor-pointer">¿Es un pago en cuotas?</Label>
                        </div>
                        {isInstallment && (
                            <div className="space-y-2">
                                <Label htmlFor="tx-installments">Cantidad de cuotas</Label>
                                <Input
                                    id="tx-installments"
                                    type="number"
                                    min="2"
                                    max="24"
                                    value={installmentsCount}
                                    onChange={(e) => setInstallmentsCount(Math.min(24, Math.max(2, Number(e.target.value) || 2)))}
                                />
                            </div>
                        )}
                    </div>
                )}
                <DialogFooter className="pt-2">
                    <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                    <Button type="submit" disabled={isPending} className="font-semibold">
                        {isPending ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Guardando...</> : 'Guardar'}
                    </Button>
                </DialogFooter>
            </form>

            {/* Mini dialog nueva tarjeta */}
            <Dialog open={newCardOpen} onOpenChange={setNewCardOpen}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Nueva tarjeta</DialogTitle>
                        <DialogDescription>Sumá una tarjeta para asociarla a esta operación.</DialogDescription>
                    </DialogHeader>
                    <form action={handleCreateCard} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="card-name">Nombre</Label>
                            <Input id="card-name" name="card-name" placeholder="Ej: Visa Galicia" required />
                        </div>
                        <div className="space-y-2">
                            <Label>Tipo</Label>
                            <Select value={newCardType} onValueChange={setNewCardType}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Crédito">Crédito</SelectItem>
                                    <SelectItem value="Débito">Débito</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="card-color">Color (opcional)</Label>
                            <Input id="card-color" name="card-color" type="color" defaultValue={BRAND_PRIMARY_HEX} className="h-11 w-16 p-1" />
                        </div>
                        <DialogFooter className="pt-2">
                            <Button type="button" variant="outline" onClick={() => setNewCardOpen(false)}>Cancelar</Button>
                            <Button type="submit" disabled={isCreatingCard} className="font-semibold">
                                {isCreatingCard ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Creando...</> : 'Crear tarjeta'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    )
}
