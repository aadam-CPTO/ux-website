'use client'
import { useEffect, useState, use } from 'react'
import { useSearchParams } from 'next/navigation'
import { SECTIONS } from '@/lib/sections'
import type { Answers, Concept, Layer, Session } from '@/types'
import s from './brief.module.css'

const LAYERS: Layer[] = [
  'Layer 1 · Brand + SEO', 'Layer 2 · UX + Performance',
  'Layer 3 · UX + Performance + Tech', 'Discovery · All contributors',
]

const EMPTY: Answers = {
  primaryAudience: '', painPoints: '', audienceRefs: '', launchKpi: '', ninetyDayKpi: '',
  metricOwner: '', techConstraints: '', budgetTimeline: '', regulatory: '', hardNos: '',
  layerPurpose: '', successState: '', entryPoints: [], journeyMap: '', dropRisk: '',
  mustHave: [], niceToHave: '', remove: '', aboveFold: '', scrollOrder: '', mobileDelta: '',
  refSites: '', openFlags: '',
}

type Phase = 'loading' | 'invalid' | 'identity' | 'sections' | 'generating' | 'done'

export default function BriefPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = use(params)
  const token = useSearchParams().get('token') ?? ''
  const [phase, setPhase] = useState<Phase>('loading')
  const [session, setSession] = useState<Session | null>(null)
  const [name, setName] = useState(''); const [role, setRole] = useState('')
  const [layer, setLayer] = useState<Layer>(LAYERS[3])
  const [answers, setAnswers] = useState<Answers>(EMPTY)
  const [step, setStep] = useState(0)
  const [status, setStatus] = useState('')
  const [concept, setConcept] = useState<Concept | null>(null)

  useEffect(() => {
    if (!token) { setPhase('invalid'); return }
    fetch(`/api/sessions/${sessionId}/validate-token?token=${encodeURIComponent(token)}`)
      .then(r => r.json())
      .then(d => { if (d.valid) { setSession(d.session); setPhase('identity') } else setPhase('invalid') })
      .catch(() => setPhase('invalid'))
  }, [sessionId, token])

  function setField(id: string, value: string | string[]) {
    setAnswers(a => ({ ...a, [id]: value }))
  }
  function toggleChip(id: string, opt: string) {
    setAnswers(a => {
      const cur = (a[id as keyof Answers] as string[]) ?? []
      return { ...a, [id]: cur.includes(opt) ? cur.filter(x => x !== opt) : [...cur, opt] }
    })
  }

  async function submit() {
    setPhase('generating'); setStatus('Saving your answers…')
    try {
      const saveRes = await fetch(`/api/sessions/${sessionId}/respondents`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, role, layer, answers, token }),
      })
      const saved = await saveRes.json()
      if (!saveRes.ok) throw new Error(saved.error || 'save failed')
      setStatus('Generating your concept with Claude…')
      const genRes = await fetch('/api/generate', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ respondentId: saved.respondentId, sessionId, answers, name, role, layer }),
      })
      const gen = await genRes.json()
      if (!genRes.ok) throw new Error(gen.error || 'generation failed')
      setConcept(gen.concept); setPhase('done')
    } catch (e) {
      setStatus(`Something went wrong: ${(e as Error).message}. You can try submitting again.`)
      setPhase('sections')
    }
  }

  if (phase === 'loading') return <div className={s.wrap}><p className={s.center}>Loading…</p></div>
  if (phase === 'invalid') return <div className={s.wrap}><div className={s.center}><h1 className={s.h1}>Invalid or expired link</h1><p className="muted">Ask your facilitator for a fresh link.</p></div></div>

  if (phase === 'identity') return (
    <div className={s.wrap}>
      <div className={s.eyebrow}>{session?.projectName}</div>
      <h1 className={s.h1}>Let’s start with you</h1>
      <div className={s.field}><label className={s.label}>Your name</label><input value={name} onChange={e => setName(e.target.value)} /></div>
      <div className={s.field}><label className={s.label}>Your role</label><input value={role} onChange={e => setRole(e.target.value)} /></div>
      <div className={s.field}><label className={s.label}>Layer</label>
        <select value={layer} onChange={e => setLayer(e.target.value as Layer)}>{LAYERS.map(l => <option key={l} value={l}>{l}</option>)}</select>
      </div>
      <div className={s.footer}><span /><button className="btn btn-primary" disabled={!name || !role} onClick={() => setPhase('sections')}>Begin</button></div>
    </div>
  )

  if (phase === 'sections') {
    const section = SECTIONS[step]
    const pct = Math.round(((step + 1) / SECTIONS.length) * 100)
    return (
      <div className={s.wrap}>
        <div className={s.progressWrap}><div className="progress-track"><div className="progress-fill" style={{ width: `${pct}%` }} /></div></div>
        <div className={s.eyebrow}>Section {step + 1} / {SECTIONS.length}</div>
        <h1 className={s.h1}>{section.title}</h1>
        <p className={s.why}>{section.why}</p>
        {section.fields.map(f => (
          <div key={f.id} className={s.field}>
            <label className={s.label}>{f.label}</label>
            {f.type === 'text' && <input placeholder={f.placeholder} value={answers[f.id as keyof Answers] as string} onChange={e => setField(f.id, e.target.value)} />}
            {f.type === 'textarea' && <textarea rows={f.rows ?? 3} placeholder={f.placeholder} value={answers[f.id as keyof Answers] as string} onChange={e => setField(f.id, e.target.value)} />}
            {f.type === 'chips' && <div className={s.chips}>{(f.options ?? []).map(opt => {
              const on = ((answers[f.id as keyof Answers] as string[]) ?? []).includes(opt)
              return <span key={opt} className={`chip ${on ? 'selected' : ''}`} onClick={() => toggleChip(f.id, opt)}>{opt}</span>
            })}</div>}
          </div>
        ))}
        {status && <p className="hint">{status}</p>}
        <div className={s.footer}>
          <button className="btn btn-ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
          {step < SECTIONS.length - 1
            ? <button className="btn btn-primary" onClick={() => setStep(step + 1)}>Next</button>
            : <button className="btn btn-accent" onClick={submit}>Submit & generate</button>}
        </div>
      </div>
    )
  }

  if (phase === 'generating') return <div className={s.wrap}><div className={s.center}><h1 className={s.h1}>Working…</h1><p className="muted">{status}</p></div></div>

  return (
    <div className={s.wrap}>
      <div className={s.eyebrow}>Your concept</div>
      <h1 className={s.h1}>{concept?.hero.headline}</h1>
      <p className={s.why}>{concept?.hero.sub}</p>
      <div className="card"><p className="hint">Thanks, {name}. Your concept has been saved and shared with the facilitator.</p></div>
    </div>
  )
}
