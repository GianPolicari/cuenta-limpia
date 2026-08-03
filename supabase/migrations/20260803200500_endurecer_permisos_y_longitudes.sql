-- 1. contribute_to_goal tenía EXECUTE para anon. RLS ya lo neutralizaba (auth.uid()
-- es null sin sesión), pero no hay razón para exponer la función sin autenticar.
revoke execute on function public.contribute_to_goal(uuid, numeric) from anon;

-- 2. La anon key es pública: cualquiera puede pegarle al REST directo salteándose
-- las server actions. Las validaciones de longitud tienen que vivir en el esquema,
-- no solo en el código, o se puede inflar la tabla con textos enormes.
alter table public.transactions
  add constraint transactions_description_largo check (char_length(description) <= 500);

alter table public.transactions
  add constraint transactions_category_largo check (category is null or char_length(category) <= 100);

alter table public.custom_categories
  add constraint custom_categories_name_largo check (char_length(name) between 1 and 100);

alter table public.custom_categories
  add constraint custom_categories_type_valido check (type in ('income', 'expense'));

alter table public.cards
  add constraint cards_name_largo check (char_length(name) between 1 and 100);

alter table public.cards
  add constraint cards_color_hex check (color ~ '^#[0-9A-Fa-f]{6}$');

alter table public.recurring_transactions
  add constraint recurring_description_largo check (char_length(description) between 1 and 200);

alter table public.savings_goals
  add constraint savings_goals_name_largo check (char_length(name) between 1 and 100);

alter table public.budgets
  add constraint budgets_category_largo check (char_length(category_name) between 1 and 100);
