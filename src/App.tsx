import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Cloud, Moon, Sun, CalendarDays } from 'lucide-react'
import ThresholdChart from './components/ThresholdChart'
import { HabitEditor, SyncModal } from './components/Modals'
import { useTracker } from './hooks/useTracker'
import { dateKey, daysInMonth, monthLabel } from './lib/dates'
import { supabase } from './lib/supabase'
import type { TrackerState } from './types/tracker'
import './App.css'

const GUEST_TRACKER_KEY = 'habitly_guest_tracker_v1'

type CloudTrackerRow = {
  habits: TrackerState['habits']
  threshold: number
  logs: Record<string, number>
  display_name?: string | null
}

type PendingTransfer = {
  session: { user: { id: string; email?: string; user_metadata?: Record<string, unknown> } }
  cloud: CloudTrackerRow | null
  guest: TrackerState
}

function parseTrackerState(raw: string | null): TrackerState | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as TrackerState
    if (!Array.isArray(parsed.habits) || typeof parsed.threshold !== 'number' || typeof parsed.logs !== 'object') return null
    return parsed
  } catch {
    return null
  }
}

function readGuestState() {
  return parseTrackerState(localStorage.getItem(GUEST_TRACKER_KEY))
}

function hasGuestData(state: TrackerState | null) {
  if (!state || state.isDemo) return false
  const nonEmptyHabits = state.habits.some(h => h.name.trim().length > 0)
  const loggedDays = Object.keys(state.logs).length > 0
  return nonEmptyHabits || loggedDays
}

function toBlankTracker(theme: TrackerState['theme'], displayName?: string): TrackerState {
  return {
    habits: [],
    threshold: 1,
    logs: {},
    isDemo: false,
    theme,
    displayName,
  }
}

function App() {
  const { state, update, setScore, setState } = useTracker()
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth())
  const [selectedKey, setSelectedKey] = useState(dateKey(now))
  const [editorOpen, setEditorOpen] = useState(false)
  const [syncOpen, setSyncOpen] = useState(false)
  const [demoMenuOpen, setDemoMenuOpen] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [instagramBanner, setInstagramBanner] = useState(() => /Instagram|FBAN|FBAV/i.test(navigator.userAgent))
  const [sessionEmail, setSessionEmail] = useState<string>()
  const [sessionName, setSessionName] = useState<string>()
  const [syncStatus, setSyncStatus] = useState('Saved locally')
  const [toast, setToast] = useState<string | null>(null)
  const [pendingTransfer, setPendingTransfer] = useState<PendingTransfer | null>(null)
  const syncTimer = useRef<number | undefined>(undefined)
  const infoAutoOpened = useRef(false)

  useEffect(() => {
    if (infoAutoOpened.current) return
    infoAutoOpened.current = true
    setInfoOpen(true)
  }, [])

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
    if (sessionEmail) return
    localStorage.setItem(GUEST_TRACKER_KEY, JSON.stringify(state))
  }, [state, sessionEmail])

  const applyCloudSession = async (
    session: { user: { id: string; email?: string; user_metadata?: Record<string, unknown> } },
    cloud: CloudTrackerRow | null,
    guest: TrackerState | null,
    transferGuest: boolean,
  ) => {
    if (!supabase) return
    const displayName = (session.user.user_metadata?.full_name as string | undefined) ?? session.user.email?.split('@')[0]
    const canTransfer = transferGuest && hasGuestData(guest)
    const localLogs = canTransfer && guest ? guest.logs : {}
    const cloudLogs = cloud?.logs ?? {}
    const mergedLogs = { ...cloudLogs, ...localLogs }

    let habits = cloud?.habits ?? []
    let threshold = cloud?.threshold ?? 1
    if (!cloud && canTransfer && guest) {
      habits = guest.habits
      threshold = Math.min(Math.max(1, guest.threshold), Math.max(1, guest.habits.length))
    }

    if (!cloud && !canTransfer) {
      const blank = toBlankTracker(state.theme, displayName)
      setState(blank)
      await supabase.from('user_trackers').upsert({
        user_id: session.user.id,
        display_name: displayName ?? null,
        habits: blank.habits,
        threshold: blank.threshold,
        logs: blank.logs,
        updated_at: new Date().toISOString(),
      })
      setSessionName(displayName)
      setSyncStatus('Synced ✓')
      return
    }

    const mergedState: TrackerState = {
      habits,
      threshold,
      logs: mergedLogs,
      isDemo: false,
      theme: state.theme,
      displayName,
    }

    setState(mergedState)
    setSessionName(displayName)

    if (!cloud || canTransfer) {
      await supabase.from('user_trackers').upsert({
        user_id: session.user.id,
        display_name: displayName ?? null,
        habits: mergedState.habits,
        threshold: mergedState.threshold,
        logs: mergedState.logs,
        updated_at: new Date().toISOString(),
      })
    }
    setSyncStatus('Synced ✓')
  }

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
        const { data: cloudRaw } = await client.from('user_trackers').select('*').eq('user_id', session.user.id).maybeSingle()
        const cloud: CloudTrackerRow | null = cloudRaw
          ? {
            habits: (cloudRaw.habits as TrackerState['habits']) ?? [],
            threshold: (cloudRaw.threshold as number) ?? 1,
            logs: (cloudRaw.logs as Record<string, number>) ?? {},
            display_name: cloudRaw.display_name as string | null | undefined,
          }
          : null

        const guest = readGuestState()
        if (guest && hasGuestData(guest)) {
          setPendingTransfer({
            session: {
              user: {
                id: session.user.id,
                email: session.user.email,
                user_metadata: session.user.user_metadata as Record<string, unknown> | undefined,
              },
            },
            cloud,
            guest,
          })
          setSyncStatus('Waiting for transfer choice')
          return
        }

        await applyCloudSession(
          {
            user: {
              id: session.user.id,
              email: session.user.email,
              user_metadata: session.user.user_metadata as Record<string, unknown> | undefined,
            },
          },
          cloud,
          guest,
          false,
        )
      }
      if (event === 'SIGNED_OUT') setPendingTransfer(null)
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
      setToast('Demo scores are not savable. Please sign in to sync data.')
      return
    }
    setScore(selectedKey, score)
    navigator.vibrate?.(15)
  }

  const signIn = async () => {
    if (!supabase) return
    await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })
  }

  const signOut = async () => {
    if (!supabase) return
    await supabase.auth.signOut()
    const guest = readGuestState()
    if (guest) setState(guest)
    setSessionName(undefined)
    setSessionEmail(undefined)
    setSyncStatus('Saved locally')
  }

  const applyDemoScenario = (scenario: 'comeback' | 'streak' | 'balanced' | '28' | '29' | '30' | '31') => {
    const calendarTest = scenario === '28' || scenario === '29' || scenario === '30' || scenario === '31'
    const testYear = scenario === '28' ? 2023 : scenario === '29' ? 2024 : calendarTest ? 2026 : now.getFullYear()
    const testMonth = scenario === '28' ? 1 : scenario === '29' ? 1 : scenario === '30' ? 3 : scenario === '31' ? 0 : now.getMonth()
    const length = new Date(testYear, testMonth + 1, 0).getDate()
    const scenarioShapes: Record<'comeback' | 'streak' | 'balanced', number[]> = {
      comeback: [0.42, 0.56, 0.68, 0.34, 0.52, 0.62, 0.74, 0.82, 0.72, 0.66, 0.8, 0.76],
      streak: [0.66, 0.74, 0.82, 0.78, 0.7, 0.84, 0.88, 0.8, 0.86, 0.9, 0.82, 0.88],
      balanced: [0.52, 0.64, 0.76, 0.44, 0.58, 0.72, 0.5, 0.7, 0.62, 0.78, 0.48, 0.68],
    }
    const maxScore = Math.max(1, state.habits.length)
    const safeThreshold = Math.min(Math.max(1, state.threshold), maxScore)
    const pattern = scenarioShapes[scenario as 'comeback' | 'streak' | 'balanced'] ?? scenarioShapes.balanced
    const testLogs: Record<string, number> = {}
    for (let day = 1; day <= length; day++) {
      const ratio = pattern[(day - 1) % pattern.length]
      const centered = Math.round(safeThreshold + (ratio - 0.62) * Math.max(2, maxScore * 0.45))
      testLogs[dateKey(new Date(testYear, testMonth, day))] = Math.max(0, Math.min(maxScore, centered))
    }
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
            <strong className="month-title">{monthLabel(year, month)}</strong>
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
              ? <span>Sample data preview · <button onClick={() => setState(current => ({ ...current, habits: [], threshold: 1, logs: {}, isDemo: false }))}>Start Tracker Blank</button></span>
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
{/* 
      {infoOpen && <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setInfoOpen(false)}><div className="info-sheet" onClick={e => e.stopPropagation()}><div className="info-brand"><div><span>HABITLY</span><h2>How to use Habitly</h2></div><button onClick={() => setInfoOpen(false)} aria-label="Close">×</button></div><p>This guide opens on app launch so first-time users always know what to do. You can reopen it anytime with the i button.</p><div className="info-steps"><div><b>1</b><span><strong>Set habits and threshold</strong><small>Use Your Habits → Add/Edit. Choose the daily threshold λ₀ you want to hit.</small></span></div><div><b>2</b><span><strong>Log one score each day</strong><small>Pick a date, then tap a number from 0 to N completed habits.</small></span></div><div><b>3</b><span><strong>Read the graph</strong><small>Days at or above λ₀ count as wins and drive your monthly consistency.</small></span></div><div><b>4</b><span><strong>Sample data vs your own</strong><small>Preview scenarios anytime. Tap Start Tracker Blank to begin your own tracker.</small></span></div><div><b>5</b><span><strong>Sign in safely</strong><small>When signing in, Habitly asks before transferring guest data to that account.</small></span></div></div></div></div>} */}

{infoOpen && (
  <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setInfoOpen(false)}>
    <div className="info-sheet" onClick={e => e.stopPropagation()}>
      <div className="info-brand">
        <div>
          <span className="info-eyebrow">HOW IT WORKS · 10-SECOND GUIDE</span>
          <h2>Track habits in 2 seconds</h2>
        </div>
        <button className="info-close" onClick={() => setInfoOpen(false)} aria-label="Close">×</button>
      </div>

      {/* Concrete Real-Life Example Card */}
      <div className="info-example-box">
        <div className="example-title">💡 Simple Example</div>
        <p>
          Suppose you add <b>7 habits</b> and set your daily goal line (<b>λ₀</b>) to <b>5</b>. Tonight you finish <b>6 habits</b> → just tap <b>6</b>.
        </p>
        <div className="info-legend">
          <div className="legend-item">
            <span className="legend-dot win" />
            <span><b>5 or more:</b> Green dot (Daily goal hit!)</span>
          </div>
          <div className="legend-item">
            <span className="legend-dot dip" />
            <span><b>Less than 5:</b> Yellow dot (Slow day, progress never resets)</span>
          </div>
        </div>
      </div>

      {/* 4 Dead-Simple Steps */}
      <div className="info-steps">
        <div className="info-step">
          <b className="step-num">1</b>
          <div className="step-body">
            <strong>Clear the sample chart</strong>
            <small>
              Right now you see demo data. Tap <span className="ui-chip green">Start Tracker Blank</span> at the bottom to start fresh.
            </small>
          </div>
        </div>

        <div className="info-step">
          <b className="step-num">2</b>
          <div className="step-body">
            <strong>Add your habits & daily goal</strong>
            <small>
              Tap <span className="ui-chip">YOUR HABITS → Edit</span> to write your habits (up to 12) and pick your dashed goal line.
            </small>
          </div>
        </div>

        <div className="info-step">
          <b className="step-num">3</b>
          <div className="step-body">
            <strong>Tap 1 number every night</strong>
            <small>
              Count how many habits you finished today and tap that number. Tap any past date on the chart to fix earlier days.
            </small>
          </div>
        </div>

        <div className="info-step">
          <b className="step-num">4</b>
          <div className="step-body">
            <strong>Auto-saved on your phone</strong>
            <small>
              No login needed. Want a backup? Tap <span className="ui-chip">Sign in to sync data</span> at the top anytime.
            </small>
          </div>
        </div>
      </div>

      <div className="info-footer">
        {state.isDemo ? (
          <>
            <button className="info-secondary-btn" onClick={() => setInfoOpen(false)}>
              Try Demo First
            </button>
            <button
              className="info-primary-btn emerald"
              onClick={() => {
                setState(current => ({ ...current, habits: [], threshold: 1, logs: {}, isDemo: false }))
                setInfoOpen(false)
                setEditorOpen(true)
              }}
            >
              Start My Tracker →
            </button>
          </>
        ) : (
          <button className="info-primary-btn" onClick={() => setInfoOpen(false)}>
            Got it
          </button>
        )}
      </div>
    </div>
  </div>
)}

      {pendingTransfer && <div className="modal-backdrop" role="dialog" aria-modal="true">
        <div className="transfer-modal" onClick={e => e.stopPropagation()}>
          <div className="sheet-head">
            <div>
              <span className="eyebrow">ACCOUNT MERGE</span>
              <h2>Choose how to start</h2>
            </div>
          </div>
          <p>
            We found local data saved on this device. Pick one option below.
          </p>
          <ul>
            <li><b>Use cloud data only:</b> load only this account's cloud tracker.</li>
            <li><b>Transfer local data:</b> copy this device data into this account.</li>
            <li>If both have the same date, local value will replace cloud value for that date.</li>
          </ul>
          <div className="transfer-actions">
            <button
              className="ghost-button"
              onClick={async () => {
                const pending = pendingTransfer
                setPendingTransfer(null)
                if (!pending) return
                setSyncStatus('Syncing…')
                await applyCloudSession(pending.session, pending.cloud, pending.guest, false)
              }}
            >
              Keep cloud only
            </button>
            <button
              className="google-button"
              onClick={async () => {
                const pending = pendingTransfer
                setPendingTransfer(null)
                if (!pending) return
                setSyncStatus('Syncing…')
                await applyCloudSession(pending.session, pending.cloud, pending.guest, true)
              }}
            >
              Transfer local data
            </button>
          </div>
        </div>
      </div>}

      <HabitEditor open={editorOpen} habits={state.habits} threshold={state.threshold} onClose={() => setEditorOpen(false)} onChange={(habits, threshold) => { update({ habits, threshold }); setEditorOpen(false) }} />
      <SyncModal open={syncOpen} onClose={() => setSyncOpen(false)} available={!!supabase} signedIn={!!sessionEmail} email={sessionEmail} onSignIn={signIn} onSignOut={signOut} />

      {toast && <div className="app-toast" role="status"><span>{toast}</span></div>}
    </main>
  )
}

export default App
