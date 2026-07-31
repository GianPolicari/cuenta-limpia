// Helpers de fecha compartidos (antes duplicados por pantalla)

export const MONTHS_ES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

// Formatea un YYYY-MM-DD como "16 jul 2026" parseando en horario local
// (el sufijo T00:00:00 evita el corrimiento de día de UTC).
export function formatDate(d: string) {
    return new Date(d + 'T00:00:00').toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' })
}

// Fecha de hoy en horario LOCAL como YYYY-MM-DD.
// No usar toISOString(): devuelve UTC y a la noche (AR = UTC-3) adelanta el día,
// corriendo cargas de fin de mes al mes siguiente.
export function todayLocal() {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
