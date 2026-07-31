'use client'

import { useEffect, useState } from 'react'

// Los SVG de recharts no aceptan variables CSS: hay que resolver los tokens a
// valores computados, y re-resolverlos cuando cambia el tema (clase en <html>).
// También expone prefers-reduced-motion para desactivar animaciones de charts.
// Pasar arrays estables (constantes de módulo): el effect solo se re-suscribe
// si cambian los nombres de las variables.
export function useChartTheme(cssVars: string[], fallbacks: string[]) {
    const [colors, setColors] = useState<string[]>(fallbacks)
    const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)

    const varsKey = cssVars.join(',')

    useEffect(() => {
        const resolveColors = () => {
            const style = getComputedStyle(document.documentElement)
            setColors(cssVars.map((v, i) => style.getPropertyValue(v).trim() || fallbacks[i]))
        }
        resolveColors()
        const observer = new MutationObserver(resolveColors)
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
        setPrefersReducedMotion(mq.matches)
        const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches)
        mq.addEventListener('change', handler)
        return () => {
            observer.disconnect()
            mq.removeEventListener('change', handler)
        }
        // varsKey resume cssVars/fallbacks; los consumidores pasan constantes de módulo
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [varsKey])

    return { colors, prefersReducedMotion }
}
