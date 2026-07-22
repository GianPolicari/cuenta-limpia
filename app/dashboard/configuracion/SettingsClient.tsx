'use client'

import { useState, useEffect, useTransition } from 'react'
import { BRAND_PRIMARY_HEX } from '@/lib/theme'
import { useRouter } from 'next/navigation'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/empty-state'
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import {
    Dialog, DialogContent, DialogDescription, DialogFooter,
    DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { Amount } from '@/components/ui/amount'
import { cn } from '@/lib/utils'
import {
    User, CreditCard, Tag, Mail, Calendar, Shield,
    LogOut, Plus, Trash2, Pencil, Loader2, Check, RefreshCw,
} from 'lucide-react'
import { toast } from 'sonner'

import {
    addCard, updateCard, deleteCard,
    addCategory, updateCategory, deleteCategory,
    upsertBudget, deleteBudget,
    addRecurring, updateRecurring, deleteRecurring,
    resetDevDatabase,
} from './actions'

// ==================== TYPES ====================

type CardRow = { id: string; name: string; card_type: string; color: string | null }
type CategoryRow = { id: string; name: string; type: string }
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

// ==================== MAIN COMPONENT ====================

interface SettingsClientProps {
    email: string
    createdAt: string
    signOut: () => Promise<void>
    initialCards: CardRow[]
    initialCategories: CategoryRow[]
    initialBudgets: BudgetRow[]
    initialRecurring: RecurringRow[]
    isDev?: boolean
}

const CARD_TYPES = ['CrÃ©dito', 'DÃ©bito']

export default function SettingsClient({
    email,
    createdAt,
    signOut,
    initialCards,
    initialCategories,
    initialBudgets,
    initialRecurring,
    isDev = false,
}: SettingsClientProps) {
    const [activeTab, setActiveTab] = useState('tarjetas')
    const [resetOpen, setResetOpen] = useState(false)
    const [isResetting, startResetTransition] = useTransition()

    function handleReset() {
        startResetTransition(async () => {
            const result = await resetDevDatabase()
            if (result.error) {
                toast.error(`âŒ ${result.error}`)
                return
            }
            setResetOpen(false)
            toast.success('âœ… Base de datos reseteada')
        })
    }

    return (
        <div className="cl-animate-enter min-h-screen bg-background p-6 lg:p-8">
            {/* Header */}
            <div className="mb-8">
                <h1 className="text-2xl font-bold tracking-tight text-foreground lg:text-3xl">
                    ConfiguraciÃ³n
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    Tu perfil, tus tarjetas y tus categorÃ­as
                </p>
            </div>

            {/* Profile + Account strip */}
            <div className="mb-8 grid gap-4 sm:grid-cols-2">
                <Card>
                    <CardContent className="flex items-center gap-4 py-4">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-subtle">
                            <User className="h-5 w-5 text-primary" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                                <Mail className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                                <p className="truncate text-sm font-medium text-foreground">{email || 'â€”'}</p>
                            </div>
                            {createdAt && (
                                <div className="mt-0.5 flex items-center gap-2">
                                    <Calendar className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                                    <p className="text-xs text-muted-foreground">Miembro desde {createdAt}</p>
                                </div>
                            )}
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="flex items-center justify-between py-4">
                        <div className="flex items-center gap-3">
                            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-expense-subtle">
                                <Shield className="h-5 w-5 text-expense" aria-hidden="true" />
                            </div>
                            <div>
                                <p className="text-sm font-medium text-foreground">SesiÃ³n</p>
                                <p className="text-xs text-muted-foreground">CerrÃ¡ tu sesiÃ³n actual</p>
                            </div>
                        </div>
                        <form action={signOut}>
                            <Button type="submit" variant="outline" size="sm" className="gap-2 border-expense/30 text-expense hover:bg-expense-subtle">
                                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                                Salir
                            </Button>
                        </form>
                    </CardContent>
                </Card>
            </div>

            {/* Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="mb-6 h-auto w-full flex-wrap sm:w-auto sm:flex-nowrap">
                    <TabsTrigger value="tarjetas" className="gap-2">
                        <CreditCard className="h-4 w-4" aria-hidden="true" />
                        Tarjetas
                    </TabsTrigger>
                    <TabsTrigger value="categorias" className="gap-2">
                        <Tag className="h-4 w-4" aria-hidden="true" />
                        CategorÃ­as
                    </TabsTrigger>
                    <TabsTrigger value="recurrentes" className="gap-2">
                        <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        Recurrentes
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="tarjetas">
                    <TarjetasTab initialCards={initialCards} />
                </TabsContent>
                <TabsContent value="categorias">
                    <CategoriasTab
                        initialCategories={initialCategories}
                        initialBudgets={initialBudgets}
                    />
                </TabsContent>
                <TabsContent value="recurrentes">
                    <RecurrentesTab initialRecurring={initialRecurring} initialCards={initialCards} />
                </TabsContent>
            </Tabs>

            {/* Dev Zone â€” solo visible en NODE_ENV=development */}
            {isDev && (
                <section className="mt-12 rounded-xl border border-expense/20 bg-expense-subtle p-6">
                    <h2 className="mb-1 text-base font-semibold text-expense">Zona de desarrollo</h2>
                    <p className="mb-4 text-sm text-muted-foreground">
                        Borra todos los datos de tu cuenta. Solo visible en entorno de desarrollo.
                    </p>
                    <Button
                        variant="destructive"
                        className="gap-2"
                        onClick={() => setResetOpen(true)}
                    >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        Resetear base de datos
                    </Button>

                    <Dialog open={resetOpen} onOpenChange={setResetOpen}>
                        <DialogContent className="sm:max-w-sm">
                            <DialogHeader>
                                <DialogTitle>Â¿EstÃ¡s seguro?</DialogTitle>
                                <DialogDescription>
                                    Esto eliminarÃ¡ todas tus transacciones, tarjetas, metas, presupuestos y configuraciones. Esta acciÃ³n no se puede deshacer.
                                </DialogDescription>
                            </DialogHeader>
                            <DialogFooter className="pt-2">
                                <Button variant="outline" onClick={() => setResetOpen(false)}>
                                    Cancelar
                                </Button>
                                <Button
                                    variant="destructive"
                                    disabled={isResetting}
                                    onClick={handleReset}
                                >
                                    {isResetting ? (
                                        <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Reseteando...</>
                                    ) : (
                                        <><Trash2 className="h-4 w-4" aria-hidden="true" /> Confirmar reset</>
                                    )}
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </section>
            )}
        </div>
    )
}

// ==================== TAB: TARJETAS ====================

function TarjetasTab({ initialCards }: { initialCards: CardRow[] }) {
    const [addOpen, setAddOpen] = useState(false)
    const [editCard, setEditCard] = useState<CardRow | null>(null)
    const [deleteTarget, setDeleteTarget] = useState<CardRow | null>(null)
    const [isPending, startTransition] = useTransition()
    const [error, setError] = useState<string | null>(null)
    const router = useRouter()

    function handleAdd(formData: FormData) {
        startTransition(async () => {
            const result = await addCard(formData)
            if (result.error) {
                setError(result.error)
                toast.error("âš  No pudimos agregar la tarjeta. ProbÃ¡ de nuevo.", { description: result.error })
                return
            }
            setError(null)
            setAddOpen(false)
            toast.success("âœ… Tarjeta agregada")
            router.refresh()
        })
    }

    function handleEdit(formData: FormData) {
        if (!editCard) return
        startTransition(async () => {
            const result = await updateCard(editCard.id, formData)
            if (result.error) {
                setError(result.error)
                toast.error("âš  No pudimos guardar los cambios. ProbÃ¡ de nuevo.", { description: result.error })
                return
            }
            setError(null)
            setEditCard(null)
            toast.success("âœ… Tarjeta actualizada")
            router.refresh()
        })
    }

    function handleDelete(id: string) {
        startTransition(async () => {
            const result = await deleteCard(id)
            if (result?.error) {
                toast.error("âš  No pudimos eliminar la tarjeta. ProbÃ¡ de nuevo.", { description: result.error })
                return
            }
            setDeleteTarget(null)
            toast.success("âœ… Tarjeta eliminada")
            router.refresh()
        })
    }

    return (
        <div className="space-y-4">
            {/* Add button */}
            <div className="flex justify-end">
                <Dialog open={addOpen} onOpenChange={setAddOpen}>
                    <DialogTrigger asChild>
                        <Button className="cl-press gap-2">
                            <Plus className="h-4 w-4" aria-hidden="true" /> Agregar tarjeta
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
                        <DialogHeader>
                            <DialogTitle>Nueva tarjeta</DialogTitle>
                            <DialogDescription>AgregÃ¡ una tarjeta de crÃ©dito o dÃ©bito.</DialogDescription>
                        </DialogHeader>
                        {error && <div className="rounded-lg border border-expense/20 bg-expense-subtle p-3 text-center text-sm text-expense">{error}</div>}
                        <CardForm onSubmit={handleAdd} isPending={isPending} onCancel={() => setAddOpen(false)} />
                    </DialogContent>
                </Dialog>
            </div>

            {/* Edit Dialog */}
            <Dialog open={!!editCard} onOpenChange={(o) => !o && setEditCard(null)}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Editar tarjeta</DialogTitle>
                        <DialogDescription>ModificÃ¡ los datos de la tarjeta.</DialogDescription>
                    </DialogHeader>
                    {error && <div className="rounded-lg border border-expense/20 bg-expense-subtle p-3 text-center text-sm text-expense">{error}</div>}
                    {editCard && <CardForm onSubmit={handleEdit} isPending={isPending} onCancel={() => setEditCard(null)} defaults={editCard} />}
                </DialogContent>
            </Dialog>

            {/* Delete confirmation */}
            <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Â¿Eliminar esta tarjeta?</DialogTitle>
                        <DialogDescription>Esta acciÃ³n no se puede deshacer.</DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="pt-2">
                        <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>Cancelar</Button>
                        <Button type="button" variant="destructive" disabled={isPending} onClick={() => deleteTarget && handleDelete(deleteTarget.id)}>
                            {isPending ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Eliminando...</> : 'Eliminar'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Table */}
            {initialCards.length === 0 ? (
                <EmptyState
                    icon={CreditCard}
                    title="Sin tarjetas"
                    description="AgregÃ¡ tu primera tarjeta para empezar a organizar tus gastos."
                />
            ) : (
                <Card>
                    <CardContent className="p-0">
                        <div className="overflow-x-auto">
                        <Table className="min-w-[500px]">
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="text-muted-foreground">Nombre</TableHead>
                                    <TableHead className="text-muted-foreground">Tipo</TableHead>
                                    <TableHead className="w-20 text-muted-foreground"><span className="sr-only">Acciones</span></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody className="cl-stagger-fade">
                                {initialCards.map((c) => (
                                    <TableRow key={c.id}>
                                        <TableCell className="font-medium text-foreground">
                                            <div className="flex items-center gap-2">
                                                <div
                                                    className="h-3 w-3 rounded-full border border-border shadow-sm"
                                                    style={{ backgroundColor: c.color || 'var(--muted-foreground)' }}
                                                />
                                                {c.name}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={c.card_type === 'CrÃ©dito' ? 'info' : 'neutral'}>
                                                {c.card_type}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex gap-1">
                                                <Button variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground hover:text-info" aria-label={`Editar ${c.name}`} onClick={() => setEditCard(c)}>
                                                    <Pencil className="h-4 w-4" aria-hidden="true" />
                                                </Button>
                                                <Button variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground hover:text-expense" aria-label={`Eliminar ${c.name}`} disabled={isPending} onClick={() => setDeleteTarget(c)}>
                                                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        </div>
                    </CardContent>
                </Card>
            )}
        </div>
    )
}

function CardForm({ onSubmit, isPending, onCancel, defaults }: {
    onSubmit: (fd: FormData) => void; isPending: boolean; onCancel: () => void; defaults?: CardRow
}) {
    const [cardType, setCardType] = useState(defaults?.card_type ?? '')
    const [color, setColor] = useState(defaults?.color ?? BRAND_PRIMARY_HEX)
    return (
        <form action={(fd) => {
            fd.set('card_type', cardType)
            fd.set('color', color)
            onSubmit(fd)
        }} className="space-y-4">
            <div className="space-y-2">
                <Label htmlFor="card-name">Nombre</Label>
                <Input id="card-name" name="name" placeholder="Ej: Visa Galicia" required defaultValue={defaults?.name ?? ''} />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                    <Label htmlFor="card-type">Tipo</Label>
                    <Select value={cardType} onValueChange={setCardType}>
                        <SelectTrigger id="card-type"><SelectValue placeholder="SeleccionÃ¡" /></SelectTrigger>
                        <SelectContent>
                            {CARD_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="card-color-form">Color</Label>
                    <div className="flex items-center gap-2">
                        <Input
                            id="card-color-form"
                            type="color"
                            value={color}
                            onChange={(e) => setColor(e.target.value)}
                            className="h-10 w-14 cursor-pointer p-1"
                        />
                        <span className="text-xs uppercase text-muted-foreground">{color}</span>
                    </div>
                </div>
            </div>
            <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit" disabled={isPending || !cardType}>
                    {isPending ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Guardando...</> : 'Guardar'}
                </Button>
            </DialogFooter>
        </form>
    )
}

// ==================== TAB: CATEGORÃAS ====================

function CategoriasTab({
    initialCategories,
    initialBudgets,
}: {
    initialCategories: CategoryRow[]
    initialBudgets: BudgetRow[]
}) {
    const [addOpen, setAddOpen] = useState(false)
    const [editCat, setEditCat] = useState<CategoryRow | null>(null)
    const [deleteTarget, setDeleteTarget] = useState<CategoryRow | null>(null)
    const [isPending, startTransition] = useTransition()
    const [error, setError] = useState<string | null>(null)
    const [budgets, setBudgets] = useState<BudgetRow[]>(initialBudgets)
    const router = useRouter()

    const expenseCats = initialCategories.filter((c) => c.type === 'expense')
    const incomeCats = initialCategories.filter((c) => c.type === 'income')

    function handleUpsertBudget(categoryName: string, amount: number) {
        const prevBudgets = budgets
        setBudgets((prev) => {
            const exists = prev.find((b) => b.category_name === categoryName)
            if (exists) return prev.map((b) => b.category_name === categoryName ? { ...b, monthly_amount: amount } : b)
            return [...prev, { id: `temp-${Date.now()}`, category_name: categoryName, monthly_amount: amount }]
        })
        startTransition(async () => {
            const result = await upsertBudget(categoryName, amount)
            if (result.error) {
                setBudgets(prevBudgets)
                toast.error("âš  No pudimos guardar el presupuesto. ProbÃ¡ de nuevo.", { description: result.error })
            } else {
                toast.success("âœ… Presupuesto guardado")
                router.refresh()
            }
        })
    }

    function handleDeleteBudget(categoryName: string) {
        const prevBudgets = budgets
        setBudgets((prev) => prev.filter((b) => b.category_name !== categoryName))
        startTransition(async () => {
            const result = await deleteBudget(categoryName)
            if (result.error) {
                setBudgets(prevBudgets)
                toast.error("âš  No pudimos eliminar el presupuesto. ProbÃ¡ de nuevo.", { description: result.error })
            } else {
                router.refresh()
            }
        })
    }

    function handleAdd(formData: FormData) {
        startTransition(async () => {
            const result = await addCategory(formData)
            if (result.error) {
                setError(result.error)
                toast.error("âš  No pudimos crear la categorÃ­a. ProbÃ¡ de nuevo.", { description: result.error })
                return
            }
            setError(null); setAddOpen(false);
            toast.success("âœ… CategorÃ­a creada");
            router.refresh()
        })
    }

    function handleEdit(formData: FormData) {
        if (!editCat) return
        startTransition(async () => {
            const result = await updateCategory(editCat.id, formData)
            if (result.error) {
                setError(result.error)
                toast.error("âš  No pudimos guardar los cambios. ProbÃ¡ de nuevo.", { description: result.error })
                return
            }
            setError(null); setEditCat(null);
            toast.success("âœ… CategorÃ­a actualizada")
            router.refresh()
        })
    }

    function handleDelete(id: string) {
        startTransition(async () => {
            const result = await deleteCategory(id)
            if (result?.error) {
                toast.error("âš  No pudimos eliminar la categorÃ­a. ProbÃ¡ de nuevo.", { description: result.error })
                return
            }
            setDeleteTarget(null)
            toast.success("âœ… CategorÃ­a eliminada")
            router.refresh()
        })
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">Tus categorÃ­as para gastos e ingresos</p>
                <Dialog open={addOpen} onOpenChange={setAddOpen}>
                    <DialogTrigger asChild>
                        <Button className="cl-press gap-2">
                            <Plus className="h-4 w-4" aria-hidden="true" /> Agregar categorÃ­a
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
                        <DialogHeader>
                            <DialogTitle>Nueva categorÃ­a</DialogTitle>
                            <DialogDescription>CreÃ¡ una categorÃ­a para organizar tus operaciones.</DialogDescription>
                        </DialogHeader>
                        {error && <div className="rounded-lg border border-expense/20 bg-expense-subtle p-3 text-center text-sm text-expense">{error}</div>}
                        <CategoryForm onSubmit={handleAdd} isPending={isPending} onCancel={() => setAddOpen(false)} />
                    </DialogContent>
                </Dialog>
            </div>

            {/* Edit dialog */}
            <Dialog open={!!editCat} onOpenChange={(o) => !o && setEditCat(null)}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Editar categorÃ­a</DialogTitle>
                        <DialogDescription>ModificÃ¡ el nombre y el tipo de la categorÃ­a.</DialogDescription>
                    </DialogHeader>
                    {editCat && <CategoryForm onSubmit={handleEdit} isPending={isPending} onCancel={() => setEditCat(null)} defaults={editCat} />}
                </DialogContent>
            </Dialog>

            {/* Delete confirmation */}
            <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Â¿Eliminar esta categorÃ­a?</DialogTitle>
                        <DialogDescription>Esta acciÃ³n no se puede deshacer.</DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="pt-2">
                        <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>Cancelar</Button>
                        <Button type="button" variant="destructive" disabled={isPending} onClick={() => deleteTarget && handleDelete(deleteTarget.id)}>
                            {isPending ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Eliminando...</> : 'Eliminar'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {initialCategories.length === 0 ? (
                <EmptyState
                    icon={Tag}
                    title="Sin categorÃ­as"
                    description="AgregÃ¡ categorÃ­as para organizar tus gastos e ingresos."
                    action={
                        <Button className="gap-2" onClick={() => setAddOpen(true)}>
                            <Plus className="h-4 w-4" aria-hidden="true" /> Agregar categorÃ­a
                        </Button>
                    }
                />
            ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                    <CategoryGroup title="Gastos" items={expenseCats} variant="expense" onEdit={setEditCat} onDelete={setDeleteTarget} isPending={isPending} budgets={budgets} onUpsertBudget={handleUpsertBudget} onDeleteBudget={handleDeleteBudget} />
                    <CategoryGroup title="Ingresos" items={incomeCats} variant="income" onEdit={setEditCat} onDelete={setDeleteTarget} isPending={isPending} />
                </div>
            )}
        </div>
    )
}

function CategoryGroup({ title, items, variant, onEdit, onDelete, isPending, budgets, onUpsertBudget, onDeleteBudget }: {
    title: string
    items: CategoryRow[]
    variant: 'expense' | 'income'
    onEdit: (c: CategoryRow) => void
    onDelete: (c: CategoryRow) => void
    isPending: boolean
    budgets?: BudgetRow[]
    onUpsertBudget?: (categoryName: string, amount: number) => void
    onDeleteBudget?: (categoryName: string) => void
}) {
    if (items.length === 0) return null
    return (
        <Card>
            <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold text-foreground">{title}</CardTitle>
            </CardHeader>
            <CardContent className="cl-stagger space-y-2">
                {items.map((c) => (
                    <div key={c.id} className="space-y-2 rounded-lg border border-border bg-secondary/40 px-3 py-2">
                        <div className="flex items-center justify-between">
                            <Badge variant={variant}>{c.name}</Badge>
                            <div className="flex gap-1">
                                <Button variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground hover:text-info" aria-label={`Editar ${c.name}`} onClick={() => onEdit(c)}>
                                    <Pencil className="h-4 w-4" aria-hidden="true" />
                                </Button>
                                <Button variant="ghost" size="icon" className="h-11 w-11 text-muted-foreground hover:text-expense" aria-label={`Eliminar ${c.name}`} disabled={isPending} onClick={() => onDelete(c)}>
                                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </Button>
                            </div>
                        </div>
                        {variant === 'expense' && onUpsertBudget && onDeleteBudget && (
                            <BudgetInput
                                categoryName={c.name}
                                currentBudget={budgets?.find((b) => b.category_name === c.name)?.monthly_amount ?? null}
                                onSave={onUpsertBudget}
                                onClear={onDeleteBudget}
                                isPending={isPending}
                            />
                        )}
                    </div>
                ))}
            </CardContent>
        </Card>
    )
}

function BudgetInput({ categoryName, currentBudget, onSave, onClear, isPending }: {
    categoryName: string
    currentBudget: number | null
    onSave: (categoryName: string, amount: number) => void
    onClear: (categoryName: string) => void
    isPending: boolean
}) {
    const [value, setValue] = useState(currentBudget !== null ? String(currentBudget) : '')
    const [dirty, setDirty] = useState(false)

    /* eslint-disable react-hooks/set-state-in-effect */
    useEffect(() => {
        setValue(currentBudget !== null ? String(currentBudget) : '')
        setDirty(false)
    }, [currentBudget])
    /* eslint-enable react-hooks/set-state-in-effect */

    function handleSave() {
        const num = parseFloat(value.replace(',', '.'))
        if (!value.trim() || isNaN(num) || num <= 0) {
            if (currentBudget !== null) {
                onClear(categoryName)
                setValue('')
                setDirty(false)
            }
            return
        }
        onSave(categoryName, num)
        setDirty(false)
    }

    return (
        <div className="flex items-center gap-2">
            <Label htmlFor={`budget-${categoryName}`} className="shrink-0 text-xs text-muted-foreground">
                Presupuesto mensual
            </Label>
            <div className="flex flex-1 items-center gap-1">
                <span className="text-xs text-muted-foreground">$</span>
                <Input
                    id={`budget-${categoryName}`}
                    type="number"
                    min="1"
                    step="1"
                    placeholder="Sin tope"
                    value={value}
                    onChange={(e) => { setValue(e.target.value); setDirty(true) }}
                    onBlur={handleSave}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleSave() } }}
                    className="h-11 text-xs"
                    aria-label={`Presupuesto mensual para ${categoryName}`}
                    disabled={isPending}
                />
                {dirty && value.trim() !== '' && (
                    <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-11 w-11 text-income hover:bg-income-subtle"
                        onClick={handleSave}
                        aria-label="Guardar presupuesto"
                        disabled={isPending}
                    >
                        <Check className="h-4 w-4" aria-hidden="true" />
                    </Button>
                )}
                {currentBudget !== null && !dirty && (
                    <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-11 w-11 text-muted-foreground hover:text-expense"
                        onClick={() => { onClear(categoryName); setValue(''); setDirty(false) }}
                        aria-label={`Eliminar presupuesto de ${categoryName}`}
                        disabled={isPending}
                    >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                )}
            </div>
        </div>
    )
}

function CategoryForm({ onSubmit, isPending, onCancel, defaults }: {
    onSubmit: (fd: FormData) => void; isPending: boolean; onCancel: () => void; defaults?: CategoryRow
}) {
    const [catType, setCatType] = useState(defaults?.type ?? '')
    return (
        <form action={(fd) => { fd.set('type', catType); onSubmit(fd) }} className="space-y-4">
            <div className="space-y-2">
                <Label htmlFor="cat-name">Nombre</Label>
                <Input id="cat-name" name="name" placeholder="Ej: Gimnasio" required defaultValue={defaults?.name ?? ''} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="cat-type">Tipo</Label>
                <Select value={catType} onValueChange={setCatType}>
                    <SelectTrigger id="cat-type"><SelectValue placeholder="Gasto o ingreso" /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="expense">Gasto</SelectItem>
                        <SelectItem value="income">Ingreso</SelectItem>
                    </SelectContent>
                </Select>
            </div>
            <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>
                <Button type="submit" disabled={isPending || !catType}>
                    {isPending ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Guardando...</> : 'Guardar'}
                </Button>
            </DialogFooter>
        </form>
    )
}

// ==================== TAB: RECURRENTES ====================

function RecurrentesTab({
    initialRecurring,
    initialCards,
}: {
    initialRecurring: RecurringRow[]
    initialCards: CardRow[]
}) {
    const [recurring, setRecurring] = useState<RecurringRow[]>(initialRecurring)
    const [addOpen, setAddOpen] = useState(false)
    const [editRec, setEditRec] = useState<RecurringRow | null>(null)
    const [deleteTarget, setDeleteTarget] = useState<RecurringRow | null>(null)
    const [isPending, startTransition] = useTransition()
    const [error, setError] = useState<string | null>(null)
    const router = useRouter()

    function handleAdd(formData: FormData) {
        const prevRecurring = recurring
        const tempId = `temp-${Date.now()}`
        const cardId = formData.get('card_id') as string
        const cardName = initialCards.find(c => c.id === cardId)?.name ?? null
        const optimistic: RecurringRow = {
            id: tempId,
            description: formData.get('description') as string,
            amount: Number(formData.get('amount')),
            transaction_type: formData.get('transaction_type') as string,
            category: (formData.get('category') as string) || null,
            card_id: cardId && cardId !== 'none' ? cardId : null,
            day_of_month: Number(formData.get('day_of_month')),
            is_active: formData.get('is_active') === 'true',
            cards: cardName ? { name: cardName } : null,
        }
        setRecurring(prev => [...prev, optimistic].sort((a, b) => a.description.localeCompare(b.description)))
        setAddOpen(false)

        startTransition(async () => {
            const result = await addRecurring(formData)
            if (result.error) {
                setRecurring(prevRecurring)
                setError(result.error)
                toast.error('âš  No pudimos agregar la recurrente. ProbÃ¡ de nuevo.', { description: result.error })
                setAddOpen(true)
                return
            }
            setError(null)
            toast.success('âœ… Recurrente agregada')
            router.refresh()
        })
    }

    function handleEdit(formData: FormData) {
        if (!editRec) return
        const prevRecurring = recurring
        const cardId = formData.get('card_id') as string
        const cardName = initialCards.find(c => c.id === cardId)?.name ?? null
        const updated: RecurringRow = {
            ...editRec,
            description: formData.get('description') as string,
            amount: Number(formData.get('amount')),
            transaction_type: formData.get('transaction_type') as string,
            category: (formData.get('category') as string) || null,
            card_id: cardId && cardId !== 'none' ? cardId : null,
            day_of_month: Number(formData.get('day_of_month')),
            is_active: formData.get('is_active') === 'true',
            cards: cardName ? { name: cardName } : null,
        }
        setRecurring(prev => prev.map(r => r.id === editRec.id ? updated : r))
        setEditRec(null)

        startTransition(async () => {
            const result = await updateRecurring(editRec.id, formData)
            if (result.error) {
                setRecurring(prevRecurring)
                setError(result.error)
                toast.error('âš  No pudimos guardar los cambios. ProbÃ¡ de nuevo.', { description: result.error })
                setEditRec(editRec)
                return
            }
            setError(null)
            toast.success('âœ… Recurrente actualizada')
            router.refresh()
        })
    }

    function handleDelete(id: string) {
        const prevRecurring = recurring
        setRecurring(prev => prev.filter(r => r.id !== id))
        setDeleteTarget(null)
        startTransition(async () => {
            const result = await deleteRecurring(id)
            if (result?.error) {
                setRecurring(prevRecurring)
                toast.error('âš  No pudimos eliminar la recurrente. ProbÃ¡ de nuevo.', { description: result.error })
                return
            }
            toast.success('âœ… Recurrente eliminada')
            router.refresh()
        })
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">Tus gastos e ingresos que se repiten cada mes</p>
                <Dialog open={addOpen} onOpenChange={setAddOpen}>
                    <DialogTrigger asChild>
                        <Button className="cl-press gap-2">
                            <Plus className="h-4 w-4" aria-hidden="true" /> Nueva recurrente
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
                        <DialogHeader>
                            <DialogTitle>Nueva recurrente</DialogTitle>
                            <DialogDescription>
                                AgregÃ¡ un gasto o ingreso fijo para no olvidarte de registrarlo cada mes.
                            </DialogDescription>
                        </DialogHeader>
                        {error && (
                            <div className="rounded-lg border border-expense/20 bg-expense-subtle p-3 text-center text-sm text-expense">
                                {error}
                            </div>
                        )}
                        <RecurringForm
                            onSubmit={handleAdd}
                            isPending={isPending}
                            onCancel={() => setAddOpen(false)}
                            cards={initialCards}
                        />
                    </DialogContent>
                </Dialog>
            </div>

            {/* Edit Dialog */}
            <Dialog open={!!editRec} onOpenChange={(o) => !o && setEditRec(null)}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Editar recurrente</DialogTitle>
                        <DialogDescription>ModificÃ¡ los datos de la operaciÃ³n recurrente.</DialogDescription>
                    </DialogHeader>
                    {error && (
                        <div className="rounded-lg border border-expense/20 bg-expense-subtle p-3 text-center text-sm text-expense">
                            {error}
                        </div>
                    )}
                    {editRec && (
                        <RecurringForm
                            onSubmit={handleEdit}
                            isPending={isPending}
                            onCancel={() => setEditRec(null)}
                            cards={initialCards}
                            defaults={editRec}
                        />
                    )}
                </DialogContent>
            </Dialog>

            {/* Delete confirmation */}
            <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Â¿Eliminar esta recurrente?</DialogTitle>
                        <DialogDescription>Esta acciÃ³n no se puede deshacer.</DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="pt-2">
                        <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={isPending}
                            onClick={() => deleteTarget && handleDelete(deleteTarget.id)}
                        >
                            {isPending ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Eliminando...</> : 'Eliminar'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* List */}
            {recurring.length === 0 ? (
                <EmptyState
                    icon={RefreshCw}
                    title="Sin recurrentes todavÃ­a"
                    description="AgregÃ¡ tus gastos e ingresos fijos para no olvidarte de registrarlos."
                    action={
                        <Button className="gap-2" onClick={() => setAddOpen(true)}>
                            <Plus className="h-4 w-4" /> Nueva recurrente
                        </Button>
                    }
                />
            ) : (
                <Card>
                    <CardContent className="p-0">
                        <div className="overflow-x-auto">
                        <Table className="min-w-[640px]">
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="text-muted-foreground">DescripciÃ³n</TableHead>
                                    <TableHead className="text-muted-foreground">Monto</TableHead>
                                    <TableHead className="text-muted-foreground">Tipo</TableHead>
                                    <TableHead className="text-muted-foreground">DÃ­a</TableHead>
                                    <TableHead className="text-muted-foreground">Estado</TableHead>
                                    <TableHead className="w-20 text-muted-foreground"><span className="sr-only">Acciones</span></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody className="cl-stagger-fade">
                                {recurring.map((r) => (
                                    <TableRow key={r.id}>
                                        <TableCell className="font-medium text-foreground">
                                            <div>
                                                {r.description}
                                                {r.cards?.name && (
                                                    <div className="mt-0.5">
                                                        <Badge variant="neutral" className="text-xs">
                                                            {r.cards.name}
                                                        </Badge>
                                                    </div>
                                                )}
                                                {r.category && (
                                                    <div className="mt-0.5">
                                                        <Badge variant="neutral" className="text-xs">
                                                            {r.category}
                                                        </Badge>
                                                    </div>
                                                )}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Amount
                                                value={r.amount}
                                                kind={r.transaction_type === 'income' ? 'income' : 'expense'}
                                                showIcon={false}
                                                className="text-sm font-semibold"
                                            />
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={r.transaction_type === 'income' ? 'income' : 'expense'}>
                                                {r.transaction_type === 'income' ? 'Ingreso' : 'Gasto'}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="pending">DÃ­a {r.day_of_month}</Badge>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={r.is_active ? 'info' : 'neutral'}>
                                                {r.is_active ? 'Activa' : 'Inactiva'}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex gap-1">
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-11 w-11 text-muted-foreground hover:text-info"
                                                    aria-label={`Editar ${r.description}`}
                                                    onClick={() => setEditRec(r)}
                                                >
                                                    <Pencil className="h-4 w-4" aria-hidden="true" />
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-11 w-11 text-muted-foreground hover:text-expense"
                                                    aria-label={`Eliminar ${r.description}`}
                                                    disabled={isPending}
                                                    onClick={() => setDeleteTarget(r)}
                                                >
                                                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        </div>
                    </CardContent>
                </Card>
            )}
        </div>
    )
}

function RecurringForm({
    onSubmit,
    isPending,
    onCancel,
    cards,
    defaults,
}: {
    onSubmit: (fd: FormData) => void
    isPending: boolean
    onCancel: () => void
    cards: CardRow[]
    defaults?: RecurringRow
}) {
    const [txType, setTxType] = useState(defaults?.transaction_type ?? 'expense')
    const [cardId, setCardId] = useState(defaults?.card_id ?? 'none')
    const [isActive, setIsActive] = useState(defaults?.is_active ?? true)

    return (
        <form
            action={(fd) => {
                fd.set('transaction_type', txType)
                fd.set('card_id', cardId)
                fd.set('is_active', String(isActive))
                onSubmit(fd)
            }}
            className="space-y-4"
        >
            <div className="space-y-2">
                <Label htmlFor="rec-description">DescripciÃ³n</Label>
                <Input
                    id="rec-description"
                    name="description"
                    placeholder="Ej: Alquiler, Sueldo, Netflix"
                    required
                    defaultValue={defaults?.description ?? ''}
                />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                    <Label htmlFor="rec-amount">Monto</Label>
                    <Input
                        id="rec-amount"
                        name="amount"
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="0.00"
                        required
                        defaultValue={defaults?.amount ?? ''}
                    />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="rec-day">DÃ­a del mes (1â€“28)</Label>
                    <Input
                        id="rec-day"
                        name="day_of_month"
                        type="number"
                        min="1"
                        max="28"
                        placeholder="1"
                        required
                        defaultValue={defaults?.day_of_month ?? ''}
                    />
                </div>
            </div>

            <div className="space-y-2">
                <Label id="rec-type-label">Tipo</Label>
                <div role="group" aria-labelledby="rec-type-label" className="flex gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => setTxType('expense')}
                        aria-pressed={txType === 'expense'}
                        className={cn(
                            'flex-1',
                            txType === 'expense' && 'border-expense/40 bg-expense-subtle text-expense hover:bg-expense-subtle'
                        )}
                    >
                        Gasto
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => setTxType('income')}
                        aria-pressed={txType === 'income'}
                        className={cn(
                            'flex-1',
                            txType === 'income' && 'border-income/40 bg-income-subtle text-income hover:bg-income-subtle'
                        )}
                    >
                        Ingreso
                    </Button>
                </div>
            </div>

            <div className="space-y-2">
                <Label htmlFor="rec-category">CategorÃ­a (opcional)</Label>
                <Input
                    id="rec-category"
                    name="category"
                    placeholder="Ej: Servicios, Sueldo"
                    defaultValue={defaults?.category ?? ''}
                />
            </div>

            {txType === 'expense' && (
                <div className="space-y-2">
                    <Label htmlFor="rec-card">Tarjeta (opcional)</Label>
                    <Select value={cardId} onValueChange={setCardId}>
                        <SelectTrigger id="rec-card">
                            <SelectValue placeholder="Sin tarjeta" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="none">Sin tarjeta</SelectItem>
                            {cards.map((c) => (
                                <SelectItem key={c.id} value={c.id}>
                                    {c.name} ({c.card_type})
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            )}

            <div className="flex items-center gap-3 rounded-lg border border-border bg-secondary/40 px-3 py-3">
                <Switch
                    id="rec-active"
                    checked={isActive}
                    onCheckedChange={setIsActive}
                />
                <Label htmlFor="rec-active" className="cursor-pointer text-sm">
                    {isActive ? 'Activa â€” se va a sugerir cada mes' : 'Inactiva â€” no se va a sugerir'}
                </Label>
            </div>

            <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={onCancel}>
                    Cancelar
                </Button>
                <Button type="submit" disabled={isPending}>
                    {isPending ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Guardando...</> : 'Guardar'}
                </Button>
            </DialogFooter>
        </form>
    )
}
