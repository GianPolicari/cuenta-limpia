-- La categoría se guarda como texto en transactions, recurring_transactions y
-- budgets. Renombrarla en custom_categories dejaba el historial con el nombre
-- viejo y desconectaba el presupuesto. El trigger propaga el cambio en la misma
-- transacción: o se renombra todo, o nada.
-- SECURITY INVOKER (default): RLS sigue limitando cada update a las filas propias.
create or replace function public.propagar_renombre_categoria()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Mismo nombre puede existir como ingreso y como gasto: acotar por tipo.
  update public.transactions
    set category = new.name
    where user_id = new.user_id and category = old.name and transaction_type = old.type;

  update public.recurring_transactions
    set category = new.name
    where user_id = new.user_id and category = old.name and transaction_type = old.type;

  -- Los presupuestos son solo de gastos. Si ya hay uno con el nombre nuevo, el
  -- unique(user_id, category_name) corta y se revierte el renombre completo.
  if old.type = 'expense' then
    update public.budgets
      set category_name = new.name
      where user_id = new.user_id and category_name = old.name;
  end if;

  return new;
end;
$$;

-- Las funciones de trigger no se llaman por REST: nadie necesita EXECUTE.
revoke execute on function public.propagar_renombre_categoria() from public, anon, authenticated;

drop trigger if exists propagar_renombre_categoria on public.custom_categories;
create trigger propagar_renombre_categoria
  after update of name on public.custom_categories
  for each row
  when (old.name is distinct from new.name)
  execute function public.propagar_renombre_categoria();
