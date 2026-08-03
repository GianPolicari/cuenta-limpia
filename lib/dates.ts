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

// Años seleccionables en los filtros: dos atrás y dos adelante del actual.
export function yearOptions() {
    const current = new Date().getFullYear()
    return Array.from({ length: 5 }, (_, i) => String(current - 2 + i))
}

// Cantidad de días de un mes (month 1-indexed: 1 = enero).
export function daysInMonth(year: number, month: number) {
    return new Date(year, month, 0).getDate()
}

// Rango [inicio, fin] del mes como YYYY-MM-DD, para filtrar transaction_date.
export function monthRange(year: number, month: number) {
    const mm = String(month).padStart(2, '0')
    return {
        startDate: `${year}-${mm}-01`,
        endDate: `${year}-${mm}-${String(daysInMonth(year, month)).padStart(2, '0')}`,
    }
}

// ¿Una fecha YYYY-MM-DD cae dentro del mes/año dados? Compara los dígitos:
// parsear a Date acá reintroduce el corrimiento de día por zona horaria.
export function isInMonth(date: string, month: number, year: number) {
    return Number(date.slice(0, 4)) === year && Number(date.slice(5, 7)) === month
}

// Suma meses a una fecha YYYY-MM-DD clampeando el día al último del mes destino.
// new Date(2026, 1, 31) desborda al 3 de marzo: sin el clamp, una compra del 31/01
// en 3 cuotas dejaba a febrero sin cuota y cargaba dos en marzo.
export function addMonthsClamped(date: string, monthsToAdd: number) {
    const [y, m, d] = date.split('-').map(Number)
    const totalMonths = (m - 1) + monthsToAdd
    const year = y + Math.floor(totalMonths / 12)
    const month = ((totalMonths % 12) + 12) % 12 + 1
    const day = Math.min(d, daysInMonth(year, month))
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
