# CuentaLimpia — Contexto del Proyecto

## Stack
Next.js 16 App Router · React 19 · Supabase (PostgreSQL + RLS) · Tailwind v4 · shadcn/ui · sonner · recharts · lucide-react · Vercel

## Supabase
- project_id: `gvtkufuatosxlblloxtg` (sa-east-1)
- Aplicar migraciones DB vía Supabase MCP (`apply_migration` / `execute_sql`), nunca via CLI (password no configurada)
- El MCP aplica en remoto pero **no versiona el archivo**: guardar siempre el `.sql` en `supabase/migrations/<version>_<nombre>.sql`
- Insertar `user_id: user.id` explícitamente en todas las server actions
- Solo se usa la **anon key** (no hay service_role en el código): RLS es el único límite real

## Convenciones de código
- **Antes de escribir código de Next.js, leer la guía correspondiente en `node_modules/next/dist/docs/`** (App Router en `01-app/`): es la documentación de la versión instalada. Si la carpeta no existe, correr `npm install`
- UI optimista: guardar prev → actualizar estado → llamar action → revertir si error → toast (sonner)
- Server actions en `actions.ts` dentro de cada carpeta de ruta
- Tipos en `types/` o inline si son simples
- **Nunca devolver `error.message` crudo de Postgres al cliente**: usar `dbError(error, 'contexto')` de `lib/db-error.ts` (filtra nombres de tablas/constraints y loguea el crudo en el servidor)
- **Toda validación de datos tiene que existir también en el esquema.** La anon key es pública: se puede llamar al REST directo salteándose las server actions, así que lo que solo valida el código no valida nada
- Las validaciones del código deben coincidir con el CHECK de la tabla (si el form dice 1–28, la action no puede aceptar 31)

## Ciclo mensual (invariante del producto)
- Ninguna pantalla puede mostrar ni sumar datos de otro mes que el visible
- Usar siempre los helpers de `lib/dates.ts`; no hacer aritmética de fechas a mano
- `new Date(y, m + i, d)` **desborda** (31/01 +1 mes → 03/03): usar `addMonthsClamped`
- Las filas optimistas se filtran con `isInMonth` antes de entrar al estado
- Fechas como `YYYY-MM-DD` en hora argentina (`todayLocal`), nunca `toISOString()`
- Mes/año actual siempre con `currentPeriod()`: el servidor corre en UTC y `new Date().getMonth()` adelanta el mes desde las 21 h

## lib/ — módulos compartidos
- `dates.ts` — `MONTHS_ES`, `formatDate`, `todayLocal`, `currentPeriod`, `daysInMonth`, `monthRange`, `isInMonth`, `addMonthsClamped`, `yearOptions`
- `installments.ts` — `buildInstallments`: única fuente del cálculo de cuotas (la usan la server action y la UI optimista)
- `db-error.ts` — `dbError`: mapea códigos de Postgres a mensajes en voseo
- `format.ts` — `formatARS`, `formatMoney`, `formatCuota`
- `theme.ts` / `use-chart-theme.ts` — colores de marca y tema de recharts

## Design System
- Tokens semánticos: `income` (ingresos), `expense` (gastos), `info` (estado saludable / < 75%), `pending` (75-99%), `expense` (≥ 100%)
- Touch targets mínimo 44px (h-11)
- `text-primary-foreground` sobre fondos `bg-primary` (nunca `text-white` hardcodeado)
- Spinners en botones siempre acompañados de texto label

## Copy / Voz
- Voseo rioplatense en todo el copy ("Guardá", "Eliminá", "¿Estás seguro?")
- "operación" no "transacción", "gasto" no "egreso"
- Toasts con emoji (✅ éxito, ⚠ error — set permitido del DS: ✅ ⚠ 🗑️ 💸)

## Agentes disponibles
- `cl-feature-builder` — features nuevas end-to-end con datos
- `cl-screen-migrator` — restyle/migración de pantallas existentes al DS
- `cl-design-guardian` — QA visual (read-only, usar tras cambios visuales)
- `cl-ux-advisor` — decisiones de UX/IA antes de implementar (read-only)

## DB — Tablas
- `cards` · `transactions` (cuota_actual, total_cuotas) · `custom_categories` · `budgets` · `recurring_transactions` · `recurring_applied` · `savings_goals`
- RLS en las 7 tablas con `(select auth.uid()) = user_id` — el `select` evita que se reevalúe por fila
- Índice central: `transactions (user_id, transaction_date desc)`; todo filtro mensual pega ahí
- CHECKs activos: montos > 0, `transaction_type in ('income','expense')`, coherencia de cuotas, largos de texto, `cards.color` hex
- `recurring_transactions.day_of_month` está acotado a **1–28** (form, action y CHECK tienen que decir lo mismo)
- `unique(recurring_id, applied_month, applied_year)` en `recurring_applied` actúa como lock anti-duplicado
- Trigger `propagar_renombre_categoria`: la categoría es texto en `transactions`, `recurring_transactions` y `budgets`; renombrarla en `custom_categories` las actualiza en la misma transacción
- `contribute_to_goal` es SECURITY INVOKER con `search_path = ''` y EXECUTE solo para `authenticated`

## Seguridad
- Cabeceras en `next.config.ts` (CSP, X-Frame-Options, HSTS, etc.). Si se agrega un dominio externo, sumarlo a `connect-src`
- `proxy.ts` es el único guard de rutas: usa `getUser()` (valida el JWT), no `getSession()`
- Toda server action que escribe empieza con `getUser()` y corta si no hay sesión
- Cambio de contraseña solo con sesión de `PASSWORD_RECOVERY`; mínimo 8 caracteres
- Pendientes de config en el dashboard de Supabase: activar leaked password protection y revisar la allow-list de Redirect URLs

## Rutas
- `/` redirige a `/dashboard` (no hay landing) · `/login` `/register` `/olvide-password` `/reset-password`
- `/onboarding` — wizard 3 pasos (fuera del DashboardLayout, route group)
- `/dashboard` · `/dashboard/ingresos-egresos` · `/dashboard/tarjetas` · `/dashboard/metas` · `/dashboard/configuracion`

## Nav
- Sidebar desktop: 5 ítems
- Bottom nav mobile: los mismos 5 ítems, con `mobileLabel` para los nombres largos ("Operaciones", "Ajustes")
