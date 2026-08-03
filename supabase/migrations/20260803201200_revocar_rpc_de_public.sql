-- Postgres otorga EXECUTE a PUBLIC por defecto, y anon lo hereda: revocarlo solo
-- de anon no hacía nada. Hay que sacárselo a PUBLIC y otorgarlo explícitamente.
revoke execute on function public.contribute_to_goal(uuid, numeric) from public;
revoke execute on function public.contribute_to_goal(uuid, numeric) from anon;
grant execute on function public.contribute_to_goal(uuid, numeric) to authenticated;
