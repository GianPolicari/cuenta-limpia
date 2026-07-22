-- ============================================================
-- Rollback de alertas de presupuesto por email
-- Revierte 20260527000001_create_alert_tables.sql
--
-- Los presupuestos (tabla `budgets`) NO se tocan: la feature de
-- topes por categoría y su barra de progreso siguen vigentes.
-- Solo se elimina el canal de avisos por email.
--
-- ⚠️ DESTRUCTIVO: borra el historial de alertas enviadas y las
-- preferencias de cada usuario. No hay vuelta atrás.
-- ============================================================

-- Las policies caen solas con el DROP TABLE, no hace falta borrarlas.
drop table if exists alert_log;
drop table if exists budget_alert_overrides;
drop table if exists user_alert_preferences;
