import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Cloud, Moon, Sun, CalendarDays } from 'lucide-react'
import ThresholdChart from './components/ThresholdChart'
import { HabitEditor, SyncModal } from './components/Modals'
import { useTracker } from './hooks/useTracker'
import { dateKey, daysInMonth, monthLabel } from './lib/dates'
import { supabase } from './lib/supabase'
import './App.css'

function App() {
  const { state, update, setScore, setState } = useTracker()
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth())
  const [selectedKey, setSelectedKey] = useState(dateKey(now))
  const [editorOpen, setEditorOpen] = useState(false)
  const [syncOpen, setSyncOpen] = useState(false)
  const [demoPrompt, setDemoPrompt] = useState(false)
  const [pendingDemoScore, setPendingDemoScore] = useState<number | null>(null)
  const [demoMenuOpen, setDemoMenuOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [instagramBanner, setInstagramBanner] = useState(() => /Instagram|FBAN|FBAV/i.test(navigator.userAgent))
  const [sessionEmail, setSessionEmail] = useState<string>()
  const [sessionName, setSessionName] = useState<string>()
  const [syncStatus, setSyncStatus] = useState('Saved locally')
  const [toast, setToast] = useState<string | null>(null)
  const syncTimer = useRef<number | undefined>(undefined)

  const selectedDate = useMemo(() => {
    const [y, m, d] = selectedKey.split('-').map(Number)
    return new Date(y, m - 1, d)
  }, [selectedKey])

  const days = daysInMonth(year, month)
  const monthKeys = useMemo(() => Array.from({ length: days }, (_, i) => dateKey(new Date(year, month, i + 1))), [year, month, days])
  const trackedKeys = useMemo(() => {
    const current = year === now.getFullYear() && month === now.getMonth()
    const end = current ? now.getDate() : days
    const future = year > now.getFullYear() || (year === now.getFullYear() && month > now.getMonth())
    if (future) return []
    return monthKeys.slice(0, end)
  }, [monthKeys, year, month, days, now])

  const wins = trackedKeys.filter(key => (state.logs[key] ?? -1) >= state.threshold).length
  const tracked = trackedKeys.length

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    client.auth.getSession().then(({ data }) => {
      setSessionEmail(data.session?.user.email)
      setSessionName(data.session?.user.user_metadata?.full_name as string | undefined)
    })
    const { data } = client.auth.onAuthStateChange(async (event, session) => {
      setSessionEmail(session?.user.email)
      setSessionName(session?.user.user_metadata?.full_name as string | undefined)
      if (event === 'SIGNED_IN' && session?.user) {
        setSyncStatus('Syncing…')
        const { data: cloud } = await client.from('user_trackers').select('*').eq('user_id', session.user.id).maybeSingle()
        const localLogs = state.isDemo ? {} : state.logs
        const mergedLogs = { ...(cloud?.logs as Record<string, number> | undefined), ...localLogs }
        const displayName = (session.user.user_metadata?.full_name as string | undefined) ?? session.user.email?.split('@')[0]
        const merged = {
          display_name: displayName,
          habits: (cloud?.habits as typeof state.habits | undefined) ?? state.habits,
          threshold: (cloud?.threshold as number | undefined) ?? state.threshold,
          logs: mergedLogs,
        }
        setSessionName(displayName)
        setState(current => ({ ...current, displayName, habits: merged.habits, threshold: merged.threshold, logs: merged.logs, isDemo: false }))
        await client.from('user_trackers').upsert({ user_id: session.user.id, ...merged, updated_at: new Date().toISOString() })
        setSyncStatus('Synced ✓')
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const client = supabase
    if (!client || !sessionEmail) return
    window.clearTimeout(syncTimer.current)
    syncTimer.current = window.setTimeout(async () => {
      const { data: auth } = await client.auth.getSession()
      const user = auth.session?.user
      if (!user) return
      setSyncStatus('Syncing…')
      await client.from('user_trackers').upsert({
        user_id: user.id,
        display_name: state.displayName ?? sessionName ?? user.user_metadata?.full_name ?? user.email?.split('@')[0] ?? null,
        habits: state.habits,
        threshold: state.threshold,
        logs: state.logs,
        updated_at: new Date().toISOString(),
      })
      setSyncStatus('Synced ✓')
    }, 500)
  }, [state.habits, state.threshold, state.logs, sessionEmail])

  const moveMonth = (direction: -1 | 1) => {
    const next = new Date(year, month + direction, 1)
    setYear(next.getFullYear())
    setMonth(next.getMonth())
    const inCurrentMonth = next.getFullYear() === now.getFullYear() && next.getMonth() === now.getMonth()
    setSelectedKey(inCurrentMonth ? dateKey(now) : dateKey(next))
  }

  const logScore = (score: number) => {
    const [y, m, d] = selectedKey.split('-').map(Number)
    const selected = new Date(y, m - 1, d)
    if (selected > now) {
      setToast('Future dates can’t be logged yet.')
      return
    }
    if (state.isDemo) {
      setPendingDemoScore(score)
      setDemoPrompt(true)
      return
    }
    setScore(selectedKey, score)
    navigator.vibrate?.(15)
  }

  const keepDemo = () => {
    if (pendingDemoScore !== null) setScore(selectedKey, pendingDemoScore)
    setPendingDemoScore(null)
    setDemoPrompt(false)
  }

  const startBlank = () => {
    setState(current => ({ ...current, logs: pendingDemoScore !== null ? { [selectedKey]: pendingDemoScore } : {}, isDemo: false }))
    if (pendingDemoScore !== null) navigator.vibrate?.(15)
    setPendingDemoScore(null)
    setDemoPrompt(false)
  }

  const signIn = async () => {
    if (!supabase) return
    await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })
  }

  const signOut = async () => {
    if (!supabase) return
    await supabase.auth.signOut()
    setSessionName(undefined)
    setSessionEmail(undefined)
    setSyncStatus('Saved locally')
  }

  const applyDemoScenario = (scenario: 'comeback' | 'streak' | 'balanced' | '28' | '29' | '30' | '31') => {
    const calendarTest = scenario === '28' || scenario === '29' || scenario === '30' || scenario === '31'
    const testYear = scenario === '28' ? 2023 : scenario === '29' ? 2024 : calendarTest ? 2026 : now.getFullYear()
    const testMonth = scenario === '28' ? 1 : scenario === '29' ? 1 : scenario === '30' ? 3 : scenario === '31' ? 0 : now.getMonth()
    const length = new Date(testYear, testMonth + 1, 0).getDate()
    const patterns: Record<string, number[]> = {
      comeback: [3, 4, 5, 2, 4, 5, 6, 7, 6, 5, 7, 6, 7, 5, 6, 7, 7, 6, 5, 6, 7, 6, 7, 5, 6, 7, 6, 7, 6, 7, 6],
      streak: [5, 6, 6, 7, 5, 6, 7, 7, 6, 7, 5, 6, 7, 7, 6, 7, 6, 7, 7, 6, 5, 6, 7, 7, 6, 7, 7, 6, 7, 7, 6],
      balanced: [4, 5, 6, 3, 5, 7, 4, 6, 5, 7, 3, 6, 5, 7, 4, 6, 7, 5, 6, 4, 7, 5, 6, 3, 5, 7, 6, 4, 6, 7, 5],
    }
    const pattern = patterns[scenario] ?? [4, 5, 6, 7, 3, 5, 6, 7, 2, 4, 6, 7]
    const testLogs: Record<string, number> = {}
    for (let day = 1; day <= length; day++) testLogs[dateKey(new Date(testYear, testMonth, day))] = pattern[(day - 1) % pattern.length]
    setState(current => {
      const prefix = `${testYear}-${String(testMonth + 1).padStart(2, '0')}-`
      const remainingLogs = Object.fromEntries(Object.entries(current.logs).filter(([key]) => !key.startsWith(prefix)))
      return { ...current, logs: { ...remainingLogs, ...testLogs }, isDemo: true }
    })
    setYear(testYear)
    setMonth(testMonth)
    setSelectedKey(dateKey(new Date(testYear, testMonth, 1)))
    setDemoMenuOpen(false)
  }

  const selectedScore = state.logs[selectedKey]
  const isDark = state.theme === 'midnight'
  const selectedIsToday = selectedDate.getFullYear() === now.getFullYear() && selectedDate.getMonth() === now.getMonth() && selectedDate.getDate() === now.getDate()
  const selectedLabel = selectedIsToday
    ? 'TODAY'
    : new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).format(selectedDate).toUpperCase()

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  return (
    <main className={`app-shell ${isDark ? 'midnight' : 'paper'}`}>
      {instagramBanner && <div className="instagram-banner"><span>Opened in Instagram · Open in Chrome/Safari or Sync with Google to keep your data safe.</span><button onClick={() => setInstagramBanner(false)} aria-label="Dismiss">×</button></div>}

      <div className="phone-layout">
        <div className="brand-line"><div><b>HABITLY</b>{sessionEmail ? <span>{sessionName ? `Hey, ${sessionName.split(' ')[0]} 👋` : `Hey, ${sessionEmail.split('@')[0]} 👋`}</span> : <button className="sync-hint" onClick={() => setSyncOpen(true)}>Sign in to sync data <ChevronRight size={11} /></button>}</div><span className="brand-dot" /></div>
        <header className="topbar">
          <div className="month-control">
            <button onClick={() => moveMonth(-1)} aria-label="Previous month"><ChevronLeft size={16} /></button>
            <label className="month-date-picker" title="Pick date"><strong>{monthLabel(year, month)}</strong><ChevronRight size={12} className="date-chevron" /><input type="date" value={selectedKey} max={dateKey(now)} onChange={e => { if (!e.target.value) return; const picked = new Date(`${e.target.value}T12:00:00`); if (picked > now) return; setSelectedKey(e.target.value); setYear(picked.getFullYear()); setMonth(picked.getMonth()) }} /></label>
            <button onClick={() => moveMonth(1)} aria-label="Next month"><ChevronRight size={16} /></button>
          </div>
          <div className="header-actions">
            <button className="app-info-button" onClick={() => setInfoOpen(true)} aria-label="About Habitly">i</button>
            <div className="win-pill" title={syncStatus}><span>{wins}/{tracked}</span> Days ≥ λ₀</div>
            <button className="icon-button theme-button" onClick={() => update({ theme: isDark ? 'paper' : 'midnight' })} aria-label="Toggle theme">{isDark ? <Sun size={16} /> : <Moon size={16} />}</button>
            <button className="icon-button sync-button" onClick={() => setSyncOpen(true)} aria-label="Cloud sync"><Cloud size={16} /><i /></button>
          </div>
        </header>

        <section className="chart-card">
          <ThresholdChart year={year} month={month} habitsCount={state.habits.length} threshold={state.threshold} logs={state.logs} selectedKey={selectedKey} onSelect={setSelectedKey} onFutureSelect={() => setToast('Future dates can’t be logged yet.')} theme={state.theme} />
        </section>

        <section className="dock-section">
          <div className="dock-label"><CalendarDays size={13} /><label className="selected-date-picker"><span>{selectedIsToday ? 'TODAY · HOW MANY HABITS DONE TODAY?' : `${selectedLabel} · HOW MANY HABITS COMPLETED?`}</span><ChevronRight size={11} className="date-chevron" /><input type="date" value={selectedKey} max={dateKey(now)} onChange={e => { if (!e.target.value) return; const picked = new Date(`${e.target.value}T12:00:00`); if (picked > now) return; setSelectedKey(e.target.value); setYear(picked.getFullYear()); setMonth(picked.getMonth()) }} /></label></div>
          <div className={`number-dock ${state.habits.length > 9 ? 'scrollable' : ''}`} style={{ '--habit-count': state.habits.length + 1 } as React.CSSProperties}>
            {Array.from({ length: state.habits.length + 1 }, (_, score) => {
              const below = score < state.threshold
              const at = score === state.threshold
              const above = score > state.threshold
              const selected = selectedScore === score
              return <button key={score} className={`score-button ${below ? 'below' : ''} ${at ? 'at' : ''} ${above ? 'above' : ''} ${selected ? 'selected' : ''}`} onClick={() => logScore(score)}>{at ? `${score}★` : score}</button>
            })}
          </div>
        </section>

        <section className="habits-card">
          <div className="habits-head"><h2>YOUR HABITS</h2><button onClick={() => setEditorOpen(true)}>{state.habits.length ? 'Edit' : '+ Add'}</button></div>
          <div className="habit-grid">
            {state.habits.map((habit, i) => <button key={habit.id} onClick={() => setEditorOpen(true)}><span>{i + 1}.</span><b>{habit.name}</b></button>)}
          </div>
        </section>

        <div className="bottom-area">
          <div className="demo-banner">
            {state.isDemo
              ? <span>Demo data · <button onClick={startBlank}>Start My Blank Tracker</button></span>
              : <span>Preview with sample data</span>}
            <div className="demo-scenarios">
              <button className="demo-scenarios-trigger" onClick={() => setDemoMenuOpen(value => !value)}>View scenarios <ChevronRight size={12} /></button>
              {demoMenuOpen && <div className="demo-scenarios-menu">
                <button onClick={() => applyDemoScenario('comeback')}><b>Comeback</b><span>Dip, rebound &amp; consistency</span></button>
                <button onClick={() => applyDemoScenario('streak')}><b>Strong streak</b><span>Mostly winning days</span></button>
                <button onClick={() => applyDemoScenario('balanced')}><b>Balanced</b><span>Wins and temporary dips</span></button>
                <button onClick={() => applyDemoScenario('28')}><b>28 days</b><span>February layout</span></button>
                <button onClick={() => applyDemoScenario('29')}><b>29 days</b><span>Leap-year layout</span></button>
                <button onClick={() => applyDemoScenario('30')}><b>30 days</b><span>Standard month layout</span></button>
                <button onClick={() => applyDemoScenario('31')}><b>31 days</b><span>Full month layout</span></button>
              </div>}
            </div>
          </div>
        </div>
      </div>

      {demoPrompt && <div className="modal-backdrop" role="dialog" aria-modal="true"><div className="demo-modal"><span className="eyebrow">TRY HABITLY</span><h2>Start fresh or keep the demo?</h2><p>Logging a score replaces demo data for this date.</p><div><button onClick={startBlank}>Start fresh</button><button onClick={keepDemo}>Keep demo</button></div></div></div>}

      {infoOpen && <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setInfoOpen(false)}><div className="info-sheet" onClick={e => e.stopPropagation()}><div className="info-brand"><div><span>HABITLY</span><h2>Make consistency visible.</h2></div><button onClick={() => setInfoOpen(false)} aria-label="Close">×</button></div><p>Count the habits you completed, tap one number, and watch your threshold progress turn into a clear monthly pattern.</p><div className="info-steps"><div><b>1</b><span><strong>Set your key</strong><small>Keep 1–12 habits in your numbered list.</small></span></div><div><b>2</b><span><strong>Tap once</strong><small>Select today or any past date, then choose 0–N.</small></span></div><div><b>3</b><span><strong>Stay above λ₀</strong><small>Reach your threshold to count a winning day.</small></span></div></div></div></div>}

      <HabitEditor open={editorOpen} habits={state.habits} threshold={state.threshold} onClose={() => setEditorOpen(false)} onChange={(habits, threshold) => { update({ habits, threshold }); setEditorOpen(false) }} />
      <SyncModal open={syncOpen} onClose={() => setSyncOpen(false)} available={!!supabase} signedIn={!!sessionEmail} email={sessionEmail} onSignIn={signIn} onSignOut={signOut} />

      {toast && <div className="app-toast" role="status"><span>{toast}</span></div>}
    </main>
  )
}

export default App
