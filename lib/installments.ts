// Plan de cuotas: una sola fuente de verdad para el cálculo, usada por la server
// action que inserta y por la UI optimista que las muestra antes del refetch.
// Si cada lado la calcula por su cuenta, la fila optimista puede caer en un mes
// distinto al que termina guardando la DB.

import { addMonthsClamped } from './dates'

export type Installment = {
    transaction_date: string
    amount: number
    cuota_actual: number
    total_cuotas: number
}

// Reparte el total en N cuotas mensuales consecutivas: redondea cada una a 2
// decimales y deja el residuo en la última para que la suma cierre exacta.
export function buildInstallments(amount: number, count: number, startDate: string): Installment[] {
    const base = Math.round((amount / count) * 100) / 100
    return Array.from({ length: count }, (_, i) => ({
        transaction_date: addMonthsClamped(startDate, i),
        amount: i === count - 1
            ? Math.round((amount - base * (count - 1)) * 100) / 100
            : base,
        cuota_actual: i + 1,
        total_cuotas: count,
    }))
}
