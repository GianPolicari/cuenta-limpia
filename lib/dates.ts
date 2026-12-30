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

// Fecha de hoy en Argentina como YYYY-MM-DD, igual en el servidor y en el navegador.
// La zona va explícita: el servidor de Vercel corre en UTC (AR = UTC-3), así que
// getMonth()/getFullYear() adelantaban el mes desde las 21 h del último día.
const AR_DATE = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric', month: '2-digit', day: '2-digit',
})

export function todayLocal(now: Date = new Date()) {
    const parts = Object.fromEntries(AR_DATE.formatToParts(now).map((p) => [p.type, p.value]))
    return `${parts.year}-${parts.month}-${parts.day}`
}

// Mes (1-indexed) y año actuales en Argentina: el período inicial de cada pantalla.
export function currentPeriod(now: Date = new Date()) {
    const [year, month] = todayLocal(now).split('-').map(Number)
    return { month, year }
}

// Años seleccionables en los filtros: dos atrás y dos adelante del actual.
export function yearOptions() {
    const current = currentPeriod().year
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
