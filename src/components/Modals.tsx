import { useState } from 'react'
import { ArrowDown, ArrowUp, Cloud, Trash2, X } from 'lucide-react'
import type { Habit } from '../types/tracker'

interface EditorProps {
  open: boolean
  habits: Habit[]
  threshold: number
  onClose: () => void
  onChange: (habits: Habit[], threshold: number) => void
}

export function HabitEditor({ open, habits, threshold, onClose, onChange }: EditorProps) {
  const [draft, setDraft] = useState<Habit[]>(habits)
  const [newName, setNewName] = useState('')
  const [draftThreshold, setDraftThreshold] = useState(threshold)
  if (!open) return null
  const updateName = (id: string, name: string) => setDraft(d => d.map(h => h.id === id ? { ...h, name } : h))
  const move = (index: number, direction: -1 | 1) => setDraft(d => {
    const next = [...d]
    const target = index + direction
    if (target < 0 || target >= next.length) return d
      ;[next[index], next[target]] = [next[target], next[index]]
    return next
  })
  const add = () => {
    const name = newName.trim()
    if (!name || draft.length >= 12) return
    setDraft(d => [...d, { id: crypto.randomUUID?.() || `habit-${Date.now()}`, name }])
    setNewName('')
  }
  const remove = (id: string) => {
    setDraft(d => d.filter(h => h.id !== id))
  }
  const save = () => {
    const clean = draft.filter(h => h.name.trim()).map(h => ({ ...h, name: h.name.trim() }))
    if (!clean.length) return
    onChange(clean, Math.min(draftThreshold, clean.length))
  }

  return <div className="modal-backdrop" role="dialog" aria-modal="true">
    <div className="bottom-sheet">
      <div className="sheet-head"><div><span className="eyebrow">TRACKER SETTINGS</span><h2>Habits & threshold</h2></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
      <div className="threshold-editor">
        <div><strong>Daily threshold</strong><span>Winning day at or above</span></div>
        <div className="stepper"><button onClick={() => setDraftThreshold(v => Math.max(1, v - 1))}>−</button><b>{draftThreshold}</b><button onClick={() => setDraftThreshold(v => Math.min(draft.length || 12, v + 1))}>+</button></div>
      </div>
      <input className="threshold-range" type="range" min="1" max={Math.max(1, draft.length)} value={Math.min(draftThreshold, Math.max(1, draft.length))} onChange={e => setDraftThreshold(Number(e.target.value))} />
      <div className="habit-edit-list">
        {draft.map((habit, i) => <div className="habit-edit-row" key={habit.id}>
          <span className="habit-num">{i + 1}</span>
          <input value={habit.name} onChange={e => updateName(habit.id, e.target.value)} aria-label={`Habit ${i + 1}`} />
          <button onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><ArrowUp size={15} /></button>
          <button onClick={() => move(i, 1)} disabled={i === draft.length - 1} aria-label="Move down"><ArrowDown size={15} /></button>
          <button onClick={() => remove(habit.id)} aria-label="Delete habit"><Trash2 size={15} /></button>
        </div>)}
      </div>
      {draft.length < 12 && <div className="add-row"><input value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} placeholder="Add a habit…" /><button onClick={add}>Add</button></div>}
      <button className="primary-save" onClick={save}>Save changes</button>
    </div>
  </div>
}

interface SyncProps { open: boolean; onClose: () => void; available: boolean; signedIn: boolean; email?: string; onSignIn: () => void; onSignOut: () => void }
export function SyncModal({ open, onClose, available, signedIn, email, onSignIn, onSignOut }: SyncProps) {
  if (!open) return null
  return <div className="modal-backdrop"><div className="sync-modal"><div className="sheet-head"><div><span className="eyebrow">CLOUD SYNC</span><h2>{signedIn ? 'Your account' : 'Save across devices'}</h2></div><button className="icon-button" onClick={onClose}><X size={18} /></button></div>
    <div className="sync-copy"><Cloud size={30} /><p>{!available ? 'Cloud sync is not configured yet. Your tracker continues to save safely on this device.' : signedIn ? `Signed in as ${email || 'Google account'}` : 'Sign in with Google to merge and sync your tracker.'}</p></div>
    {available && (signedIn ? <button className="google-button" onClick={onSignOut}>Sign out</button> : <button className="google-button" onClick={onSignIn}>Continue with Google</button>)}
  </div></div>
}
