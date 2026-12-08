import { forwardRef } from 'react'
import ThresholdChart from './ThresholdChart'
import type { Habit } from '../types/tracker'

interface Props {
  year: number
  month: number
  monthName: string
  threshold: number
  habits: Habit[]
  logs: Record<string, number>
  wins: number
  tracked: number
  winRate: number
}

export const StoryCard = forwardRef<HTMLDivElement, Props>(function StoryCard(props, ref) {
  const { year, month, monthName, threshold, habits, logs, wins, tracked, winRate } = props
  return <div ref={ref} className="story-card">
    <div className="story-inner">
      <header className="story-heading">
        <div className="story-eyebrow"><span>HABIT TRACKER</span><i /></div>
        <h1>{monthName}<br />CONSISTENCY</h1>
        <p>MY THRESHOLD <b>λ₀ = {threshold}</b></p>
      </header>
      <div className="story-chart"><ThresholdChart year={year} month={month} habitsCount={habits.length} threshold={threshold} logs={logs} selectedKey="" onSelect={() => { }} compact /></div>
      <div className="story-summary">
        <div className="story-summary-title"><strong>{wins}/{tracked}</strong><div><span>DAYS ABOVE THRESHOLD</span><em>{winRate}% CONSISTENCY</em></div></div>
        <div className="story-habits">{habits.map((habit, i) => <div key={habit.id}><span>{i + 1}</span><b>{habit.name}</b></div>)}</div>
      </div>
      <footer><span>HABITLY</span><i /><b>tracked on habitly.app</b></footer>
    </div>
  </div>
})
