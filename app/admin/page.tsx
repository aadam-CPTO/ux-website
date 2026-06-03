'use client'
// TODO(prod): gate /admin behind Supabase Auth (email allowlist) or HTTP basic auth middleware.
import { useEffect, useState } from 'react'
import s from './admin.module.css'

interface SessionRow { id: string; project_name: string; status: string; respondentCount: number; created_at: string }

export default function Admin() {
  const [projectName, setProjectName] = useState(''); const [createdBy, setCreatedBy] = useState('')
  const [emails, setEmails] = useState(''); const [links, setLinks] = useState<{ email: string; url: string }[]>([])
  const [sessions, setSessions] = useState<SessionRow[]>([]); const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  async function load() {
    const d = await fetch('/api/sessions').then(r => r.json())
    setSessions(d.sessions ?? [])
  }
  useEffect(() => { load() }, [])

  async function create() {
    setBusy('create'); setError('')
    const emailList = emails.split('\n').map(e => e.trim()).filter(Boolean)
    const res = await fetch('/api/sessions', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectName, createdBy, emails: emailList, minRespondents: 2 }),
    })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) { setError(d?.error || 'Failed to create session'); setBusy(''); return }
    setLinks(d.links ?? []); setBusy(''); load()
  }
  async function runDiff(id: string) {
    setBusy(id); setError('')
    const res = await fetch('/api/diff', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId: id }) })
    if (!res.ok) {
      const d = await res.json().catch(() => ({}))
      setError(d?.error || 'Failed to run diff')
    }
    setBusy(''); load()
  }

  return (
    <div className={s.wrap}>
      <h1 className={s.h1}>Facilitator console</h1>
      <div className="card">
        <div className={s.row}>
          <div className={s.col}><div className={s.field}><label className={s.label}>Project name</label><input value={projectName} onChange={e => setProjectName(e.target.value)} /></div></div>
          <div className={s.col}><div className={s.field}><label className={s.label}>Created by</label><input value={createdBy} onChange={e => setCreatedBy(e.target.value)} /></div></div>
        </div>
        <div className={s.field}><label className={s.label}>Stakeholder emails (one per line)</label><textarea rows={3} value={emails} onChange={e => setEmails(e.target.value)} /></div>
        <button className="btn btn-primary" disabled={!projectName || !createdBy || !emails || busy === 'create'} onClick={create}>{busy === 'create' ? 'Creating…' : 'Create session'}</button>
        {error && <div className="hint" role="alert" style={{ color: 'var(--tension, #c0392b)', marginTop: '.5rem' }}>{error}</div>}
        {links.length > 0 && <div className={s.links}>{links.map(l => (
          <div key={l.email} className={s.linkRow}><span className="hint" style={{ minWidth: 140 }}>{l.email}</span><input readOnly value={l.url} onFocus={e => e.currentTarget.select()} /></div>
        ))}</div>}
      </div>

      <hr className={s.sep} />
      <h2 className="serif" style={{ fontSize: 20, marginBottom: '1rem' }}>Sessions</h2>
      {sessions.map(ss => (
        <div key={ss.id} className="card" style={{ marginBottom: '.6rem' }}>
          <div className={s.session}>
            <div>
              <strong>{ss.project_name}</strong>
              <div className="hint">{ss.respondentCount} respondents · <span className={`badge badge-${ss.status === 'diffed' ? 'aligned' : ss.status === 'ready_to_diff' ? 'priority' : 'tension'}`}>{ss.status}</span> · {new Date(ss.created_at).toLocaleDateString()}</div>
            </div>
            <div className={s.actions}>
              <a className="btn btn-ghost btn-sm" href={`/dashboard/${ss.id}`}>View diff</a>
              {(ss.status === 'ready_to_diff' || ss.status === 'diffed') && <button className="btn btn-accent btn-sm" disabled={busy === ss.id} onClick={() => runDiff(ss.id)}>{busy === ss.id ? 'Running…' : 'Run diff'}</button>}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
