'use client'

import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
} from 'recharts'
import { formatMoney } from '@/lib/format'
import { INCOME_STRONG_HEX, EXPENSE_STRONG_HEX, BORDER_LIGHT_HEX } from '@/lib/theme'
import { useChartTheme } from '@/lib/use-chart-theme'

const CHART_VARS = ['--income-strong', '--expense-strong', '--border']
const CHART_FALLBACKS = [INCOME_STRONG_HEX, EXPENSE_STRONG_HEX, BORDER_LIGHT_HEX]

interface MonthlyData {
    month: string
    gastos: number
    ingresos: number
}

interface MonthlyChartProps {
    data: MonthlyData[]
    showUSD?: boolean
}

function CustomTooltip({ active, payload, label, showUSD }: { active?: boolean; payload?: Array<{ dataKey: string; value: number; color: string }>; label?: string; showUSD?: boolean }) {
    if (active && payload && payload.length) {
        return (
            <div
                className="shadow-md"
                style={{ background: 'var(--popover)', borderRadius: '10px', padding: '12px' }}
            >
                <p className="mb-1 text-sm font-medium text-popover-foreground">{label}</p>
                {payload.map((entry, index) => (
                    <p key={index} className="text-sm" style={{ color: entry.color }}>
                        {entry.dataKey === 'ingresos' ? 'Ingresos' : 'Gastos'}: {formatMoney(entry.value, showUSD ? 'USD' : 'ARS')}
                    </p>
                ))}
            </div>
        )
    }
    return null
}

export default function MonthlyChart({ data, showUSD }: MonthlyChartProps) {
    const { colors: [incomeColor, expenseColor, borderColor], prefersReducedMotion } = useChartTheme(CHART_VARS, CHART_FALLBACKS)

    if (!data || data.length === 0) {
        return (
            <div className="flex h-[260px] sm:h-[320px] items-center justify-center text-muted-foreground">
                Sin datos mensuales disponibles
            </div>
        )
    }

    return (
        <div className="h-[260px] sm:h-[320px] w-full">
        <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} barGap={4}>
                <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={borderColor}
                    vertical={false}
                />
                <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    className="text-muted-foreground"
                    tick={{ fill: 'currentColor', fontSize: 12 }}
                />
                <YAxis
                    axisLine={false}
                    tickLine={false}
                    className="text-muted-foreground"
                    tick={{ fill: 'currentColor', fontSize: 12 }}
                    tickFormatter={(value) => `$${(value / 1000).toFixed(0)}k`}
                />
                <Tooltip content={<CustomTooltip showUSD={showUSD} />} cursor={{ fill: 'transparent' }} />
                <Bar
                    dataKey="ingresos"
                    fill={incomeColor}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={40}
                    isAnimationActive={!prefersReducedMotion}
                />
                <Bar
                    dataKey="gastos"
                    fill={expenseColor}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={40}
                    isAnimationActive={!prefersReducedMotion}
                />
            </BarChart>
        </ResponsiveContainer>
        </div>
    )
}
