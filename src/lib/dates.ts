export function dateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function keyFor(y: number, m: number, d: number): string {
  return dateKey(new Date(y, m, d))
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate()
}

export function monthLabel(year: number, month: number): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(new Date(year, month, 1))
}

export function shortMonthLabel(year: number, month: number): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short' }).format(new Date(year, month, 1)).toUpperCase()
}
