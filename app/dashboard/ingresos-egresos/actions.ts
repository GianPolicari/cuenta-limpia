'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { monthRange } from '@/lib/dates'
import { buildInstallments } from '@/lib/installments'
import { dbError } from '@/lib/db-error'

// ==================== TRANSACTIONS CRUD ====================

export async function getTransactions(month: number, year: number) {
    const supabase = await createClient()
    const { startDate, endDate } = monthRange(year, month)

    // Columnas explícitas: con select('*') viajaban también user_id y created_at,
    // que la tabla no usa. Coincide con el TxRow del cliente.
    const { data, error } = await supabase
        .from('transactions')
        .select('id, description, amount, category, transaction_type, transaction_date, card_id, cuota_actual, total_cuotas, installment_group_id')
        .gte('transaction_date', startDate)
        .lte('transaction_date', endDate)
        .order('transaction_date', { ascending: false })

    if (error) return { data: null, error: dbError(error, 'operaciones') }
    return { data, error: null }
}

export async function addTransaction(formData: FormData) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado' }

    const description = formData.get('description') as string
    const amount = parseFloat(formData.get('amount') as string)
    const category = formData.get('category') as string
    const transaction_type = formData.get('transaction_type') as string
    const transaction_date = formData.get('date') as string
    const card_id = (formData.get('card_id') as string) || null

    const isInstallment = formData.get('isInstallment') === 'true'
    const installmentsCount = parseInt(formData.get('installmentsCount') as string) || 1

    if (!description || !transaction_type || !transaction_date) {
        return { error: 'Todos los campos son obligatorios' }
    }
    if (isNaN(amount) || amount <= 0) return { error: 'El monto debe ser mayor a 0.' }

    if (isInstallment && transaction_type === 'expense' && installmentsCount > 1) {
        // Vincula todas las cuotas del mismo plan para poder eliminarlas juntas
        const installmentGroupId = crypto.randomUUID()
        const rowsToInsert = buildInstallments(amount, installmentsCount, transaction_date).map((cuota) => ({
            ...cuota,
            description,
            category: category || null,
            transaction_type,
            card_id,
            installment_group_id: installmentGroupId,
            user_id: user.id,
        }))

        const { error } = await supabase.from('transactions').insert(rowsToInsert);
        if (error) return { error: dbError(error, 'addTransaction:cuotas') }
    } else {
        const { error } = await supabase.from('transactions').insert({
            amount, transaction_date, description,
            category: category || null, transaction_type, card_id,
            user_id: user.id,
        });
        if (error) return { error: dbError(error, 'addTransaction') }
    }
    // El client de I&E refetchea puntualmente tras cada mutación;
    // revalidar también su ruta duplicaba el trabajo (re-render RSC completo).
    revalidatePath('/dashboard')
    return { error: null }
}

export async function updateTransaction(id: string, formData: FormData) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado' }

    const description = formData.get('description') as string
    const amount = parseFloat(formData.get('amount') as string)
    const category = formData.get('category') as string
    const transaction_type = formData.get('transaction_type') as string
    const transaction_date = formData.get('date') as string
    const card_id = (formData.get('card_id') as string) || null

    if (!description || !transaction_type || !transaction_date) {
        return { error: 'Todos los campos son obligatorios' }
    }
    if (isNaN(amount) || amount <= 0) return { error: 'El monto debe ser mayor a 0.' }

    const { error } = await supabase.from('transactions').update({
        amount, transaction_date, description,
        category: category || null, transaction_type, card_id,
    }).eq('id', id)

    if (error) return { error: dbError(error, 'updateTransaction') }
    revalidatePath('/dashboard')
    return { error: null }
}

export async function deleteTransaction(id: string) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado' }

    const { error } = await supabase.from('transactions').delete().eq('id', id)
    if (error) return { error: dbError(error, 'deleteTransaction') }

    revalidatePath('/dashboard')
    return { error: null }
}

// Elimina todas las cuotas de un mismo plan (mismo installment_group_id)
export async function deleteInstallmentGroup(groupId: string) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado' }

    const { error } = await supabase
        .from('transactions')
        .delete()
        .eq('installment_group_id', groupId)
        .eq('user_id', user.id)
    if (error) return { error: dbError(error, 'deleteInstallmentGroup') }

    revalidatePath('/dashboard/ingresos-egresos')
    revalidatePath('/dashboard')
    return { error: null }
}

// ==================== CATEGORIES (from Phase 2) ====================

export async function getCategoriesByType(type: string) {
    const supabase = await createClient()
    const { data, error } = await supabase
        .from('custom_categories')
        .select('id, name')
        .eq('type', type)
        .order('name')
    if (error) return []
    return data ?? []
}

// ==================== CARDS (for linking) ====================

export async function getCards() {
    const supabase = await createClient()
    const { data, error } = await supabase.from('cards').select('id, name, card_type, color').order('name')
    if (error) return []
    return data ?? []
}

// ==================== CSV IMPORT ====================

export async function batchInsertTransactions(
    rows: Array<{
        transaction_date: string
        description: string
        amount: number
        transaction_type: string
        category: string | null
    }>
) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado', inserted: 0 }

    // Una server action es un endpoint público: revalidar acá lo que valida
    // el parser en el cliente (que se puede saltear llamando la action directo).
    const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
    for (let i = 0; i < rows.length; i++) {
        const row = rows[i]
        if (!row.description?.trim() || row.description.length > 500) {
            return { error: `Fila ${i + 1}: descripción inválida.`, inserted: 0 }
        }
        if (!Number.isFinite(row.amount) || row.amount <= 0) {
            return { error: `Fila ${i + 1}: el monto debe ser mayor a 0.`, inserted: 0 }
        }
        if (row.transaction_type !== 'income' && row.transaction_type !== 'expense') {
            return { error: `Fila ${i + 1}: tipo de operación inválido.`, inserted: 0 }
        }
        if (!DATE_RE.test(row.transaction_date) || isNaN(new Date(row.transaction_date + 'T00:00:00').getTime())) {
            return { error: `Fila ${i + 1}: fecha inválida.`, inserted: 0 }
        }
    }

    const CHUNK = 500
    let inserted = 0
    for (let i = 0; i < rows.length; i += CHUNK) {
        const chunk = rows.slice(i, i + CHUNK).map((row) => ({ ...row, user_id: user.id }))
        const { error } = await supabase.from('transactions').insert(chunk)
        if (error) return { error: dbError(error, 'batchInsert'), inserted }
        inserted += chunk.length
    }
    revalidatePath('/dashboard')
    return { error: null, inserted }
}
