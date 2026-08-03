-- transactions era la única tabla caliente sin CHECKs, aunque la app ya validaba
-- estas reglas en las server actions. Llevarlas al esquema evita que un bug o una
-- llamada directa a la action meta datos que después rompen KPIs y gráficos.
-- Verificado sobre las 43 filas existentes: ninguna las viola.

alter table public.transactions
  add constraint transactions_amount_positivo check (amount > 0);

update public.transactions set transaction_type = 'expense' where transaction_type is null;

alter table public.transactions
  alter column transaction_type set not null;

alter table public.transactions
  add constraint transactions_tipo_valido check (transaction_type in ('income', 'expense'));

-- Un plan de cuotas es todo o nada, y la cuota actual vive dentro del total:
-- sin esto, una fila con cuota 5 de 3 rompe el badge y el borrado por grupo.
alter table public.transactions
  add constraint transactions_cuotas_coherentes check (
    (cuota_actual is null and total_cuotas is null)
    or (total_cuotas >= 1 and cuota_actual >= 1 and cuota_actual <= total_cuotas)
  );
