'use server'

import { createClient } from '@/utils/supabase/server'
import { revalidatePath } from 'next/cache'
import { daysInMonth } from '@/lib/dates'
import { dbError } from '@/lib/db-error'

// ==================== CARDS ====================

export async function getCards() {
    const supabase = await createClient()
    const { data, error } = await supabase.from('cards').select('*').order('name')
    if (error) return { data: null, error: dbError(error, 'configuracion') }
    return { data, error: null }
}

// El CRUD de tarjetas vive en app/dashboard/tarjetas/actions.ts (único lugar).

// ==================== CUSTOM CATEGORIES ====================

const DEFAULT_CATEGORIES = [
    { name: 'Alimentación', type: 'expense' },
    { name: 'Transporte', type: 'expense' },
    { name: 'Servicios', type: 'expense' },
    { name: 'Salud', type: 'expense' },
    { name: 'Entretenimiento', type: 'expense' },
    { name: 'Indumentaria', type: 'expense' },
    { name: 'Educación', type: 'expense' },
    { name: 'Restaurantes', type: 'expense' },
    { name: 'Sueldo', type: 'income' },
    { name: 'Freelance', type: 'income' },
    { name: 'Otros ingresos', type: 'income' },
]

export async function seedDefaultCategories() {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { count, error: countError } = await supabase
        .from('custom_categories')
        .select('*', { count: 'exact', head: true })
    if (countError) {
        console.error('seedDefaultCategories (count):', countError.message)
        return
    }
    if ((count ?? 0) > 0) return
    const { error } = await supabase
        .from('custom_categories')
        .insert(DEFAULT_CATEGORIES.map((c) => ({ ...c, user_id: user.id })))
    if (error) console.error('seedDefaultCategories (insert):', error.message)
}

export async function getCategories() {
    const supabase = await createClient()
    const { data, error } = await supabase.from('custom_categories').select('*').order('name')
    if (error) return { data: null, error: dbError(error, 'configuracion') }
    return { data, error: null }
}

export async function addCategory(formData: FormData) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado' }

    const name = formData.get('name') as string
    const type = formData.get('type') as string

    if (!name || !type) return { error: 'Nombre y tipo son obligatorios.' }

    const { error } = await supabase.from('custom_categories').insert({ name, type, user_id: user.id })
    if (error) return { error: dbError(error, 'configuracion') }
    revalidatePath('/dashboard/configuracion')
    return { error: null }
}

export async function updateCategory(id: string, formData: FormData) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado' }

    const name = formData.get('name') as string
    const type = formData.get('type') as string

    if (!name || !type) return { error: 'Nombre y tipo son obligatorios.' }

    // El trigger propagar_renombre_categoria actualiza operaciones, recurrentes y presupuesto
    const { error } = await supabase.from('custom_categories').update({ name, type }).eq('id', id)
    if (error?.code === '23505') return { error: 'Ya hay un presupuesto con ese nombre. Eliminá uno de los dos y probá de nuevo.' }
    if (error) return { error: dbError(error, 'configuracion') }
    revalidatePath('/dashboard')
    revalidatePath('/dashboard/ingresos-egresos')
    revalidatePath('/dashboard/configuracion')
    return { error: null }
}

export async function deleteCategory(id: string) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado' }

    const { error } = await supabase.from('custom_categories').delete().eq('id', id)
    if (error) return { error: dbError(error, 'configuracion') }
    revalidatePath('/dashboard/configuracion')
    return { error: null }
}

// ==================== BUDGETS ====================

export async function getBudgets() {
    const supabase = await createClient()
    const { data, error } = await supabase
        .from('budgets')
        .select('*')
        .order('category_name')
    if (error) return { data: null, error: dbError(error, 'configuracion') }
    return { data, error: null }
}

export async function upsertBudget(categoryName: string, amount: number) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado' }
    if (isNaN(amount) || amount <= 0) return { error: 'El monto debe ser mayor a 0.' }

    const { error } = await supabase
        .from('budgets')
        .upsert(
            { category_name: categoryName, monthly_amount: amount, user_id: user.id },
            { onConflict: 'user_id,category_name' }
        )
    if (error) return { error: dbError(error, 'configuracion') }
    revalidatePath('/dashboard/configuracion')
    revalidatePath('/dashboard/ingresos-egresos')
    return { error: null }
}

export async function deleteBudget(categoryName: string) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado' }

    const { error } = await supabase
        .from('budgets')
        .delete()
        .eq('category_name', categoryName)
    if (error) return { error: dbError(error, 'configuracion') }
    revalidatePath('/dashboard/configuracion')
    revalidatePath('/dashboard/ingresos-egresos')
    return { error: null }
}

// ==================== RECURRING TRANSACTIONS ====================

export async function getRecurringTransactions() {
    const supabase = await createClient()
    const { data, error } = await supabase
        .from('recurring_transactions')
        .select('*, cards(name)')
        .order('description')
    if (error) return { data: null, error: dbError(error, 'configuracion') }
    return { data, error: null }
}

export async function addRecurring(formData: FormData) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado' }

    const description = formData.get('description') as string
    const amount = Number(formData.get('amount'))
    const transaction_type = formData.get('transaction_type') as string
    const category = (formData.get('category') as string) || null
    const card_id = (formData.get('card_id') as string) || null
    const day_of_month = Number(formData.get('day_of_month'))
    const is_active = formData.get('is_active') === 'true'

    if (!description || !transaction_type) {
        return { error: 'Completá todos los campos obligatorios.' }
    }
    if (isNaN(amount) || amount <= 0) return { error: 'El monto debe ser mayor a 0.' }
    // 1–28 igual que el form y el CHECK de la tabla: con 1–31 acá, un día 30
    // pasaba la validación y devolvía el error crudo de Postgres en pantalla.
    if (isNaN(day_of_month) || day_of_month < 1 || day_of_month > 28) {
        return { error: 'El día del mes debe estar entre 1 y 28.' }
    }

    const { error } = await supabase.from('recurring_transactions').insert({
        description,
        amount,
        transaction_type,
        category,
        card_id: card_id && card_id !== 'none' ? card_id : null,
        day_of_month,
        is_active,
        user_id: user.id,
    })
    if (error) return { error: dbError(error, 'configuracion') }
    revalidatePath('/dashboard/configuracion')
    revalidatePath('/dashboard/ingresos-egresos')
    return { error: null }
}

export async function updateRecurring(id: string, formData: FormData) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado' }

    const description = formData.get('description') as string
    const amount = Number(formData.get('amount'))
    const transaction_type = formData.get('transaction_type') as string
    const category = (formData.get('category') as string) || null
    const card_id = (formData.get('card_id') as string) || null
    const day_of_month = Number(formData.get('day_of_month'))
    const is_active = formData.get('is_active') === 'true'

    if (!description || !transaction_type) {
        return { error: 'Completá todos los campos obligatorios.' }
    }
    if (isNaN(amount) || amount <= 0) return { error: 'El monto debe ser mayor a 0.' }
    // 1–28 igual que el form y el CHECK de la tabla: con 1–31 acá, un día 30
    // pasaba la validación y devolvía el error crudo de Postgres en pantalla.
    if (isNaN(day_of_month) || day_of_month < 1 || day_of_month > 28) {
        return { error: 'El día del mes debe estar entre 1 y 28.' }
    }

    const { error } = await supabase
        .from('recurring_transactions')
        .update({
            description,
            amount,
            transaction_type,
            category,
            card_id: card_id && card_id !== 'none' ? card_id : null,
            day_of_month,
            is_active,
        })
        .eq('id', id)
    if (error) return { error: dbError(error, 'configuracion') }
    revalidatePath('/dashboard/configuracion')
    revalidatePath('/dashboard/ingresos-egresos')
    return { error: null }
}

export async function deleteRecurring(id: string) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado' }

    const { error } = await supabase.from('recurring_transactions').delete().eq('id', id)
    if (error) return { error: dbError(error, 'configuracion') }
    revalidatePath('/dashboard/configuracion')
    revalidatePath('/dashboard/ingresos-egresos')
    return { error: null }
}

export async function getRecurringApplied(month: number, year: number) {
    const supabase = await createClient()
    const { data, error } = await supabase
        .from('recurring_applied')
        .select('*')
        .eq('applied_month', month)
        .eq('applied_year', year)
    if (error) return { data: null, error: dbError(error, 'configuracion') }
    return { data, error: null }
}

type RecurringRow = {
    id: string
    description: string
    amount: number
    transaction_type: string
    category: string | null
    card_id: string | null
    day_of_month: number
}

// Forma única de resultado: con un `transaction_id` opcional, el cliente no podía
// estrecharlo por `if (result.error)` — un string vacío también es falsy.
type ApplyResult = { error: string | null; transaction_id: string | null }

export async function applyRecurring(recurringId: string, month: number, year: number): Promise<ApplyResult> {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado', transaction_id: null }

    // Obtener la recurrente
    const { data: rec, error: recError } = await supabase
        .from('recurring_transactions')
        .select('id, description, amount, transaction_type, category, card_id, day_of_month')
        .eq('id', recurringId)
        .single()
    if (recError || !rec) return { error: 'Recurrente no encontrada.', transaction_id: null }

    const result = await applyOne(supabase, user.id, rec, month, year)
    if (!result.error) revalidatePath('/dashboard')
    return result
}

// Aplica una recurrente ya cargada, con el cliente y el usuario resueltos afuera.
// Separarlo permite que "Aplicar todas" pague una sola vez el getUser() y una
// sola lectura de recurrentes, en vez de repetirlas por cada ítem.
async function applyOne(
    supabase: Awaited<ReturnType<typeof createClient>>,
    userId: string,
    rec: RecurringRow,
    month: number,
    year: number
): Promise<ApplyResult> {
    // Registrar como aplicada PRIMERO: el unique(recurring_id, applied_month, applied_year)
    // actúa como lock y evita duplicar la transacción ante doble click o retry.
    const { data: applied, error: appliedError } = await supabase
        .from('recurring_applied')
        .insert({
            recurring_id: rec.id,
            applied_month: month,
            applied_year: year,
            user_id: userId,
        })
        .select('id')
        .single()
    if (appliedError) {
        if (appliedError.code === '23505') {
            return { error: 'Esta recurrente ya fue aplicada este mes.', transaction_id: null }
        }
        return { error: dbError(appliedError, 'applyRecurring'), transaction_id: null }
    }

    // Calcular la fecha: si el día no existe en ese mes, usar el último día del mes
    const day = Math.min(rec.day_of_month, daysInMonth(year, month))
    const mm = String(month).padStart(2, '0')
    const dd = String(day).padStart(2, '0')
    const transaction_date = `${year}-${mm}-${dd}`

    // Insertar la transacción
    const { data: tx, error: txError } = await supabase
        .from('transactions')
        .insert({
            description: rec.description,
            amount: rec.amount,
            transaction_type: rec.transaction_type,
            category: rec.category,
            card_id: rec.card_id,
            transaction_date,
            user_id: userId,
        })
        .select('id')
        .single()
    if (txError) {
        // Liberar el lock para que el usuario pueda reintentar
        await supabase.from('recurring_applied').delete().eq('id', applied.id)
        return { error: dbError(txError, 'applyRecurring'), transaction_id: null }
    }

    await supabase
        .from('recurring_applied')
        .update({ transaction_id: tx.id })
        .eq('id', applied.id)

    return { error: null, transaction_id: tx.id }
}

export async function applyAllPendingRecurring(
    pendingIds: string[],
    month: number,
    year: number
) {
    if (pendingIds.length === 0) return { error: null, results: [], failedIds: [] }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado', results: [], failedIds: pendingIds }

    // Una sola lectura para todo el lote: antes cada ítem repetía getUser() y su
    // propio select, así que aplicar 8 recurrentes eran 8 viajes de más.
    const { data: recs, error: recsError } = await supabase
        .from('recurring_transactions')
        .select('id, description, amount, transaction_type, category, card_id, day_of_month')
        .in('id', pendingIds)
    if (recsError) return { error: dbError(recsError, 'applyAll'), results: [], failedIds: pendingIds }

    const recById = new Map((recs ?? []).map((r) => [r.id, r]))

    // Resultados por ítem: el cliente revierte solo las que fallaron
    const results = await Promise.all(
        pendingIds.map(async (id) => {
            const rec = recById.get(id)
            if (!rec) return { id, error: 'Recurrente no encontrada.', transaction_id: null }
            const res = await applyOne(supabase, user.id, rec, month, year)
            return { id, error: res.error, transaction_id: res.transaction_id ?? null }
        })
    )
    const failedIds = results.filter((r) => r.error).map((r) => r.id)
    if (failedIds.length < pendingIds.length) revalidatePath('/dashboard')
    return {
        error: failedIds.length > 0 ? `${failedIds.length} recurrente(s) no pudieron aplicarse.` : null,
        results,
        failedIds,
    }
}

// ==================== DEV RESET ====================

export async function resetDevDatabase() {
  if (process.env.NODE_ENV !== 'development') {
    return { error: 'Solo disponible en entorno de desarrollo' }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'No autenticado' }

  // Orden respeta FK constraints:
  // recurring_applied → transactions → recurring_transactions
  // → savings_goals → budgets → custom_categories → cards
  const tables = [
    'recurring_applied',
    'transactions',
    'recurring_transactions',
    'savings_goals',
    'budgets',
    'custom_categories',
    'cards',
  ] as const

  for (const table of tables) {
    const { error } = await supabase.from(table).delete().eq('user_id', user.id)
    if (error) return { error: `Error limpiando ${table}: ${error.message}` }
  }

  revalidatePath('/dashboard', 'layout')
  return { error: null }
}
