import { redirect } from 'next/navigation'
import DashboardClient from '@/components/dashboard/DashboardClient'
import { getTransactionsByYear } from './actions'
import { currentPeriod } from '@/lib/dates'
import { checkNeedsOnboarding } from '@/app/(onboarding)/onboarding/actions'

async function fetchDolar() {
    try {
        const res = await fetch('https://dolarapi.com/v1/dolares/bolsa', { next: { revalidate: 300 } })
        if (!res.ok) throw new Error()
        const data = JSON.parse(await res.text())
        return {
            venta: data.venta as number,
            compra: data.compra as number,
            // La API no siempre informa la variación: null oculta el badge en vez de inventar un 0%
            variacion: typeof data.variacion === 'number' ? data.variacion : null,
        }
    } catch {
        return { venta: 0, compra: 0, variacion: null }
    }
}

export default async function DashboardPage() {
    const needsOnboarding = await checkNeedsOnboarding()
    if (needsOnboarding) redirect('/onboarding')

    const { month, year } = currentPeriod()
    const [dolar, transactions] = await Promise.all([
        fetchDolar(),
        getTransactionsByYear(year),
    ])

    return (
        <DashboardClient
            dolar={dolar}
            initialMonth={month}
            initialYear={year}
            transactions={transactions}
        />
    )
}
