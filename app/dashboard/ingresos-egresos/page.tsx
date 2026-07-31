import IngresosEgresosClient from './IngresosEgresosClient'
import { getTransactions, getCards } from './actions'
import { seedDefaultCategories, getCategories, getBudgets, getRecurringTransactions, getRecurringApplied } from '@/app/dashboard/configuracion/actions'

export default async function IngresosEgresosPage() {
    const now = new Date()
    const month = now.getMonth() + 1
    const year = now.getFullYear()

    // El seed solo inserta algo la primera vez en la vida del usuario (onboarding
    // ya lo corre); no bloquea a las demás queries.
    const [txRes, categoriesRes, cards, budgetsRes, recurringRes, appliedRes] = await Promise.all([
        getTransactions(month, year),
        getCategories(),
        getCards(),
        getBudgets(),
        getRecurringTransactions(),
        getRecurringApplied(month, year),
        seedDefaultCategories(),
    ])

    const allCats = (categoriesRes.data ?? []) as Array<{ id: string; name: string; type: string }>
    const expenseCats = allCats.filter((c) => c.type === 'expense').map(({ id, name }) => ({ id, name }))
    const incomeCats = allCats.filter((c) => c.type === 'income').map(({ id, name }) => ({ id, name }))

    return (
        <IngresosEgresosClient
            initialTransactions={txRes.data ?? []}
            initialMonth={month}
            initialYear={year}
            expenseCategories={expenseCats}
            incomeCategories={incomeCats}
            initialCards={cards}
            initialBudgets={budgetsRes.data ?? []}
            initialRecurring={(recurringRes.data ?? []) as unknown as Parameters<typeof IngresosEgresosClient>[0]['initialRecurring']}
            initialRecurringApplied={appliedRes.data ?? []}
        />
    )
}
