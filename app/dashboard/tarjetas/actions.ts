'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { BRAND_PRIMARY_HEX } from '@/lib/theme'
import { dbError } from '@/lib/db-error'

export async function createCard(formData: FormData) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado' }

    const name = (formData.get('name') as string)?.trim()
    const card_type = (formData.get('card_type') as string)?.trim()
    // `cards.color` es NOT NULL sin default: si el form no manda color, cae al de marca.
    const color = ((formData.get('color') as string) || '').trim() || BRAND_PRIMARY_HEX

    if (!name || !card_type) {
        return { error: 'Completá el nombre y el tipo de tarjeta.' }
    }

    const { data, error } = await supabase.from('cards').insert({
        name,
        card_type,
        color,
        user_id: user.id,
    }).select('id, name, card_type, color').single()

    if (error) return { error: dbError(error, 'tarjetas'), card: null }

    revalidatePath('/dashboard/tarjetas')
    return { error: null, card: data }
}

export async function updateCard(id: string, formData: FormData) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado' }

    const name = (formData.get('name') as string)?.trim()
    const card_type = (formData.get('card_type') as string)?.trim()
    const color = ((formData.get('color') as string) || '').trim() || BRAND_PRIMARY_HEX

    if (!name || !card_type) return { error: 'Completá el nombre y el tipo.' }

    const { error } = await supabase.from('cards')
        .update({ name, card_type, color })
        .eq('id', id)

    if (error) return { error: dbError(error, 'tarjetas') }

    revalidatePath('/dashboard/tarjetas')
    return { error: null }
}

export async function deleteCard(id: string) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return { error: 'No autenticado' }

    const { error } = await supabase.from('cards').delete().eq('id', id)
    if (error) return { error: dbError(error, 'tarjetas') }

    revalidatePath('/dashboard/tarjetas')
    return { error: null }
}
