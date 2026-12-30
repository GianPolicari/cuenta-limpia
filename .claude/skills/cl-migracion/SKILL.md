---
name: cl-migracion
description: Usar ante cualquier cambio de esquema en Supabase de CuentaLimpia — crear o modificar tablas, columnas, índices, CHECK, claves, políticas RLS, funciones, triggers o permisos, o cuando haga falta escribir una migración SQL.
---

# Migraciones de CuentaLimpia

La base es una sola y es la de producción: lo que se aplica impacta al instante en los datos reales, aunque el código siga en una rama. Por eso **nada se aplica sin el OK explícito del usuario sobre el SQL exacto que va a correr**.

- Proyecto: `gvtkufuatosxlblloxtg`
- Herramientas: las del MCP de Supabase (conector de claude.ai o plugin). Abajo van sin prefijo.
- `execute_sql` se usa solo para leer. Todo cambio de esquema va por `apply_migration`.

Seguí los pasos en orden.

## 1. Mirar el estado actual

Antes de proponer nada:

- `list_tables` con detalle de columnas, para las tablas involucradas.
- Políticas, restricciones, índices y triggers actuales, con `execute_sql`:

```sql
select tablename, policyname, cmd, roles, qual, with_check
from pg_policies where schemaname = 'public' order by 1, 2;

select conrelid::regclass as tabla, conname, pg_get_constraintdef(oid) as definicion
from pg_constraint where connamespace = 'public'::regnamespace order by 1, 2;

select tablename, indexname, indexdef
from pg_indexes where schemaname = 'public' order by 1, 2;

select c.relname as tabla, t.tgname, pg_get_triggerdef(t.oid) as definicion
from pg_trigger t join pg_class c on c.oid = t.tgrelid
where c.relnamespace = 'public'::regnamespace and not t.tgisinternal order by 1, 2;
```

- `get_advisors` de `security` y de `performance`. Guardá el resultado: es la base para saber qué es nuevo en el paso 7.

## 2. Presentar la propuesta

Mostrale al usuario estas cuatro partes:

1. **SQL completo**, tal cual se va a aplicar, y el nombre de la migración en `snake_case`.
2. **Datos existentes afectados**: cuántas filas cambian o incumplen la regla nueva, contadas con un `select`. Si hay filas que harían fallar la migración, qué se hace con ellas.
3. **Código publicado**: si la versión que hoy está en `main` sigue funcionando con el esquema nuevo.
4. **Cómo se revierte**: el SQL inverso. Si se pierden datos y no hay vuelta atrás, decilo primero y con esas palabras.

## 3. Esperar el OK

Terminá el mensaje preguntando si aplicás esa migración, y frená ahí.

- Vale como OK una respuesta afirmativa a ese SQL. El pedido original ("agregá la columna X"), un OK a otra migración o el permiso que pide la herramienta no lo reemplazan.
- Si el SQL cambia después del OK, aunque sea poco, volvé al paso 2.

## 4. Aplicar

Con `apply_migration`, nunca con el CLI de Supabase (`npx supabase ...`).

Si falla, mostrá el error y volvé al paso 2 con el SQL corregido.

## 5. Guardar el archivo

El MCP aplica en remoto pero no crea el archivo, y la versión la asigna Supabase:

1. `list_migrations` y buscá la versión que quedó para ese nombre.
2. Guardá el mismo SQL que se aplicó en `supabase/migrations/<version>_<nombre>.sql`.

## 6. Regenerar los tipos

1. `generate_typescript_types` y reemplazá `database.types.ts` completo con el resultado, sin editarlo a mano.
2. `npx tsc --noEmit` y `npm run build`. Los dos tienen que pasar.

## 7. Correr los advisors

`get_advisors` de `security` y de `performance`. Compará con lo del paso 1 y contale al usuario **solo lo nuevo**, con el link de cada aviso. Si no hay nada nuevo, decilo en una línea.

## 8. Verificar que base y código digan lo mismo

- **RLS**: toda tabla nueva lo tiene activo, con políticas `(select auth.uid()) = user_id`.
- **CHECK**: cada validación del formulario y de la server action existe también en la tabla, con los mismos límites. La anon key es pública: lo que solo valida el código no valida nada.
- **CLAUDE.md**: actualizalo si cambió algo que documenta (tablas, CHECK, índices, funciones, triggers).

## Cierre

Contale al usuario qué se aplicó y con qué versión, qué archivos cambiaron, el resultado de tipos y build, y los avisos nuevos. No commitees sin que lo pida.
