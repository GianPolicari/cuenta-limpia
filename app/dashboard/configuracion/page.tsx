import { createClient } from '@/utils/supabase/server'
import { signOut } from '@/app/login/actions'
import {
    getCards, getCategories, getBudgets, seedDefaultCategories,
    getRecurringTransactions,
} from './actions'
import SettingsClient from './SettingsClient'

export default async function ConfiguracionPage() {
    const supabase = await createClient()
    let email = ''
    let createdAt = ''

    try {
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
            email = user.email ?? ''
            createdAt = user.created_at
                ? new Date(user.created_at).toLocaleDateString('es-AR', {
                    day: '2-digit', month: 'long', year: 'numeric',
                })
                : ''
        }
    } catch { /* */ }

    // El seed solo inserta algo la primera vez (onboarding ya lo corre); en paralelo
    const [cardsRes, categoriesRes, budgetsRes, recurringRes] =
        await Promise.all([
            getCards(),
            getCategories(),
            getBudgets(),
            getRecurringTransactions(),
            seedDefaultCategories(),
        ])

    return (
        <SettingsClient
            email={email}
            createdAt={createdAt}
            signOut={signOut}
            initialCards={cardsRes.data ?? []}
            initialCategories={categoriesRes.data ?? []}
            initialBudgets={budgetsRes.data ?? []}
            initialRecurring={
                (recurringRes.data ?? []) as unknown as Parameters<typeof SettingsClient>[0]['initialRecurring']
            }
            isDev={process.env.NODE_ENV === 'development'}
        />
    )
}
