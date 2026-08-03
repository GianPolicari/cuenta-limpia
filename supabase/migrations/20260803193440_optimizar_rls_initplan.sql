-- auth.uid() dentro de una policy se reevalúa por fila. Envolverlo en (select ...)
-- lo convierte en un InitPlan que Postgres calcula una sola vez por query.
-- Misma semántica, mismos nombres: solo cambia el plan de ejecución.

alter policy "Gestión completa de transacciones propias" on public.transactions
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy "Gestión completa de tarjetas propias" on public.cards
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy "Gestión completa de categorías propias" on public.custom_categories
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy "Users manage own budgets" on public.budgets
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy "Users manage own recurring" on public.recurring_transactions
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy "Users manage own recurring_applied" on public.recurring_applied
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy "Users manage own savings_goals" on public.savings_goals
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
