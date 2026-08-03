-- Índices alineados a cómo consulta la app: RLS siempre filtra por user_id, y
-- casi toda pantalla acota además por rango de transaction_date.
-- De paso cubren las FK que el linter marcaba sin índice.

-- El índice central: getTransactions (rango del mes), getTransactionsByYear
-- (rango del año) y la vista de tarjetas. DESC acompaña el orden por defecto.
create index if not exists transactions_user_id_transaction_date_idx
  on public.transactions (user_id, transaction_date desc);

-- Gastos por tarjeta y borrado de tarjeta. Parcial: la mayoría de las
-- operaciones no tiene tarjeta asociada.
create index if not exists transactions_card_id_idx
  on public.transactions (card_id) where card_id is not null;

create index if not exists cards_user_id_idx
  on public.cards (user_id);

-- getCategories ordena por name; getCategoriesByType filtra type primero.
create index if not exists custom_categories_user_id_type_name_idx
  on public.custom_categories (user_id, type, name);

create index if not exists recurring_transactions_user_id_idx
  on public.recurring_transactions (user_id);

create index if not exists recurring_transactions_card_id_idx
  on public.recurring_transactions (card_id) where card_id is not null;

-- getRecurringApplied filtra por período exacto (mes + año).
create index if not exists recurring_applied_user_id_period_idx
  on public.recurring_applied (user_id, applied_year, applied_month);

create index if not exists recurring_applied_transaction_id_idx
  on public.recurring_applied (transaction_id) where transaction_id is not null;

create index if not exists savings_goals_user_id_idx
  on public.savings_goals (user_id);
