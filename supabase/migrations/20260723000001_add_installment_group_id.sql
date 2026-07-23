-- Vincular las cuotas de un mismo plan para poder eliminarlas juntas
alter table public.transactions
    add column if not exists installment_group_id uuid;

create index if not exists transactions_installment_group_id_idx
    on public.transactions (installment_group_id)
    where installment_group_id is not null;

-- Backfill: agrupar las cuotas ya existentes en planes.
-- Un plan = filas con misma descripcion / total_cuotas / categoria / tarjeta / tipo
-- y misma fecha de inicio (fecha - (cuota_actual - 1) meses), de modo que dos
-- compras distintas del mismo item en meses distintos NO se mezclen.
with plan_keys as (
    select distinct
        user_id,
        description,
        total_cuotas,
        category,
        card_id,
        transaction_type,
        (transaction_date - make_interval(months => (cuota_actual - 1)::int))::date as start_date
    from public.transactions
    where total_cuotas is not null
      and cuota_actual is not null
      and installment_group_id is null
),
plan_ids as (
    select *, gen_random_uuid() as gid from plan_keys
)
update public.transactions t
set installment_group_id = p.gid
from plan_ids p
where t.total_cuotas is not null
  and t.cuota_actual is not null
  and t.installment_group_id is null
  and t.user_id = p.user_id
  and t.description is not distinct from p.description
  and t.total_cuotas = p.total_cuotas
  and t.category is not distinct from p.category
  and t.card_id is not distinct from p.card_id
  and t.transaction_type = p.transaction_type
  and (t.transaction_date - make_interval(months => (t.cuota_actual - 1)::int))::date = p.start_date;
