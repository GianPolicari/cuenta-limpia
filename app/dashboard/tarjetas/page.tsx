import { createClient } from '@/utils/supabase/server'
import TarjetasClient from './TarjetasClient'
import { currentPeriod, monthRange } from '@/lib/dates'

export default async function TarjetasPage() {
    const supabase = await createClient()

    const { month, year } = currentPeriod()
    const { startDate, endDate } = monthRange(year, month)

    const [cardsRes, cuotasRes] = await Promise.all([
        supabase.from('cards').select('id, name, card_type, color').order('name'),
        supabase
            .from('transactions')
            .select('id, description, amount, transaction_date, card_id, cuota_actual, total_cuotas')
            .not('total_cuotas', 'is', null)
            .gte('transaction_date', startDate)
            .lte('transaction_date', endDate)
            .order('transaction_date', { ascending: true }),
    ])

    return (
        <TarjetasClient
            initialCards={cardsRes.data ?? []}
            cuotas={cuotasRes.data ?? []}
        />
    )
}
