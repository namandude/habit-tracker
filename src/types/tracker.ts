export type Theme = 'paper' | 'midnight'

export interface Habit {
  id: string
  name: string
}

export interface TrackerState {
  habits: Habit[]
  threshold: number
  logs: Record<string, number>
  isDemo: boolean
  theme: Theme
  displayName?: string
}
