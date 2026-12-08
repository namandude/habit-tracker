import { useState } from 'react'
import { daysInMonth, shortMonthLabel } from '../lib/dates'

interface Props {
  year: number
  month: number
  habitsCount: number
  threshold: number
  logs: Record<string, number>
  selectedKey: string
  onSelect: (key: string) => void
  onFutureSelect?: () => void
  compact?: boolean
  theme?: 'paper' | 'midnight'
}

export default function ThresholdChart({ year, month, habitsCount, threshold, logs, selectedKey, onSelect, onFutureSelect, compact = false, theme = 'paper' }: Props) {
  const [hovered, setHovered] = useState<{ d: number, count: number } | null>(null)
  const days = daysInMonth(year, month)
  const today = new Date()
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month
  const isFutureMonth = year > today.getFullYear() || (year === today.getFullYear() && month > today.getMonth())
  const maxY = Math.max(habitsCount, 8)
  const w = compact ? 420 : 380
  const h = compact ? 390 : 260
  const left = 38
  const right = 12
  const top = 18
  const bottom = 34
  const cw = w - left - right
  const ch = h - top - bottom
  const x = (day: number) => left + ((day - 1) / Math.max(days - 1, 1)) * cw
  const y = (count: number) => top + (1 - count / maxY) * ch
  const yThreshold = y(threshold)
  const thresholdRatio = yThreshold / h
  const values = Array.from({ length: days }, (_, i) => {
    const d = i + 1
    const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    return logs[key] === undefined ? null : { d, count: logs[key] }
  })
  const plotted = values.filter((v): v is { d: number; count: number } => v !== null).filter(p => !isFutureMonth && (!isCurrentMonth || p.d <= today.getDate()))
  const isDark = theme === 'midnight'
  const axis = isDark ? '#A1A1AA' : '#71717A'
  const grid = isDark ? '#292C32' : '#DDD8CF'

  return (
    <svg className="threshold-chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Daily habit threshold chart">
      <defs>
        <linearGradient id={`thresholdStroke-${compact}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={h}>
          <stop offset={thresholdRatio} stopColor="#10B981" />
          <stop offset={thresholdRatio} stopColor="#F59E0B" />
        </linearGradient>
        <clipPath id={`aboveThreshold-${compact}`}><rect x="0" y="0" width={w} height={yThreshold} /></clipPath>
        <linearGradient id={`areaFill-${compact}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#10B981" stopOpacity="0.16" />
          <stop offset="1" stopColor="#10B981" stopOpacity="0" />
        </linearGradient>
      </defs>

      {Array.from({ length: maxY + 1 }, (_, n) => (
        <g key={n}>
          <line x1={left} x2={w - right} y1={y(n)} y2={y(n)} stroke={grid} strokeWidth="1" />
          <text x={left - 13} y={y(n) + 4} textAnchor="end" fill={axis} fontSize="11" fontWeight="700" className="mono">{n}</text>
        </g>
      ))}

      {Array.from({ length: days }, (_, i) => i + 1).filter(d => d === 1 || d === days || d % 2 === 1).map(d => (
        <g key={d}><text x={x(d)} y={h - 10} textAnchor="middle" fill={axis} fontSize={compact ? 7 : days >= 30 ? 8 : 9} fontWeight="700" className="mono">{d}</text></g>
      ))}

      {plotted.length > 1 && <g>
        <polyline points={plotted.map(p => `${x(p.d)},${y(p.count)}`).join(' ')} fill="none" stroke={`url(#thresholdStroke-${compact})`} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d={`M ${x(plotted[0].d)} ${y(plotted[0].count)} ${plotted.slice(1).map(p => `L ${x(p.d)} ${y(p.count)}`).join(' ')} L ${x(plotted[plotted.length - 1].d)} ${yThreshold} L ${x(plotted[0].d)} ${yThreshold} Z`} fill={`url(#areaFill-${compact})`} clipPath={`url(#aboveThreshold-${compact})`} />
      </g>}

      <line x1={left} x2={w - right} y1={yThreshold} y2={yThreshold} stroke={isDark ? '#62656A' : '#AFAAA1'} strokeDasharray="4 4" strokeWidth="1.2" />
      <g transform={`translate(${w - 70} ${yThreshold - 13})`}><rect width="58" height="24" rx="12" fill={isDark ? '#181A1D' : '#fff'} stroke={grid} /><text x="29" y="16" textAnchor="middle" fill={axis} fontSize="10" fontWeight="700" className="mono">λ₀ = {threshold}</text></g>

      {plotted.map(p => {
        const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`
        const selected = selectedKey === key
        const active = hovered?.d === p.d || selected
        const futureDay = isCurrentMonth && p.d > today.getDate()
        if (futureDay || isFutureMonth) return null
        const markerColor = p.count >= threshold ? '#10B981' : '#F59E0B'
        const tooltipWidth = 58
        const tooltipX = Math.min(w - tooltipWidth - 5, Math.max(5, x(p.d) - tooltipWidth / 2))
        const tooltipY = Math.max(2, y(p.count) - 43)
        return <g key={p.d} onMouseEnter={() => setHovered(p)} onMouseLeave={() => setHovered(null)}>
          {active && <line x1={x(p.d)} x2={x(p.d)} y1={top} y2={h - bottom} stroke={markerColor} strokeOpacity="0.28" strokeWidth="1" strokeDasharray="2 4" />}
          {active && <circle cx={x(p.d)} cy={y(p.count)} r="9" fill={markerColor} fillOpacity="0.10" />}
          {active && <g transform={`translate(${tooltipX} ${tooltipY})`}>
            <rect width={tooltipWidth} height="26" rx="13" fill={isDark ? '#272A30' : '#18181B'} opacity="0.98" />
            <text x={tooltipWidth / 2} y="17" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="800" className="mono">{isCurrentMonth && p.d === today.getDate() ? 'TODAY' : `${shortMonthLabel(year, month)} ${p.d}`}</text>
          </g>}
          <circle cx={x(p.d)} cy={y(p.count)} r={active ? 6 : 4.5} fill={markerColor} stroke={isDark ? '#111214' : '#FFFFFF'} strokeWidth="2.5" />
          <circle cx={x(p.d)} cy={y(p.count)} r="14" fill="transparent" className="chart-marker-hit" />
        </g>
      })}

      {Array.from({ length: days }, (_, i) => {
        const d = i + 1
        const future = isFutureMonth || (isCurrentMonth && d > today.getDate())
        const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
        const colW = cw / days
        return <rect key={d} x={x(d) - colW / 2} y={top} width={colW} height={ch} fill="transparent" className={future ? 'future-column' : 'day-column'} onClick={() => future ? onFutureSelect?.() : onSelect(key)} onMouseEnter={() => setHovered(plotted.find(p => p.d === d) ?? null)} onMouseLeave={() => setHovered(null)} />
      })}
    </svg>
  )
}
