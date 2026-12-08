import { useEffect, useState } from 'react'
import type { TrackerState } from '../types/tracker'
import { dateKey, daysInMonth } from '../lib/dates'

const STORAGE_KEY = 'habitly_tracker_v1'

const starterNames = ['Sleep on time', 'No junk food', 'Daily exercise', 'Read 10 pages', '2-3L Water', 'Limit screen', 'Upskill']

function demoLogs(year: number, month: number): Record<string, number> {
  const today = new Date()
  const elapsed = year === today.getFullYear() && month === today.getMonth()
    ? today.getDate()
    : daysInMonth(year, month)
  const monthSeed = year * 12 + month
  const patterns = [
    [4, 5, 4, 5, 2, 6, 7, 6, 5, 6, 7, 6, 5, 7, 6, 4, 6, 7, 5, 6, 7, 6, 5, 7, 6, 7, 5, 6, 7, 6, 7],
    [3, 4, 6, 5, 7, 6, 6, 7, 5, 4, 5, 7, 6, 7, 7, 6, 5, 6, 7, 6, 4, 5, 6, 7, 7, 6, 5, 6, 7, 6, 7],
    [5, 6, 7, 6, 5, 4, 3, 5, 6, 7, 7, 6, 6, 5, 7, 6, 4, 5, 6, 7, 6, 5, 7, 6, 7, 6, 5, 6, 7, 6, 5],
  ]
  const pattern = patterns[Math.abs(monthSeed) % patterns.length]
  const logs: Record<string, number> = {}
  for (let day = 1; day <= elapsed; day++) {
    logs[dateKey(new Date(year, month, day))] = pattern[(day - 1 + monthSeed) % pattern.length]
  }
  return logs
}

function createDemo(): TrackerState {
  const now = new Date()
  const logs: Record<string, number> = {}
  for (let offset = -12; offset <= 2; offset++) {
    const date = new Date(now.getFullYear(), now.getMonth() + offset, 1)
    Object.assign(logs, demoLogs(date.getFullYear(), date.getMonth()))
  }
  return {
    habits: starterNames.map((name, i) => ({ id: `habit-${i + 1}`, name })),
    threshold: 5,
    logs,
    isDemo: true,
    theme: 'paper',
    displayName: undefined,
  }
}

export function useTracker() {
  const [state, setState] = useState<TrackerState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      return saved ? JSON.parse(saved) : createDemo()
    } catch {
      return createDemo()
    }
  })

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state])

  const update = (patch: Partial<TrackerState>) => setState(current => ({ ...current, ...patch }))
  const setScore = (key: string, score: number) => setState(current => ({ ...current, logs: { ...current.logs, [key]: score } }))

  return { state, update, setState, setScore }
}
