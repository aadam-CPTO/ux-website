'use client'
import { useEffect, useState, use, useCallback } from 'react'
import type { Concept, DiffItem } from '@/types'
import s from './dashboard.module.css'

interface Card { respondentId: string; name: string; role: string; concept: Concept }

export default function Dashboard({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = use(params)
  const [cards, setCards] = useState<Card[]>([])
  const [diff, setDiff] = useState<DiffItem[] | null>(null)

  const load = useCallback(async () => {
    try {
      const d = await fetch(`/api/sessions/${sessionId}/snapshot`, { cache: 'no-store' }).then(r => r.json())
      if (Array.isArray(d.cards)) setCards(d.cards)
      setDiff(d.diff ?? null)
    } catch { /* keep last good state on a transient error */ }
  }, [sessionId])

  useEffect(() => {
    load()
    const t = setInterval(load, 4000)
    return () => clearInterval(t)
  }, [load])

  return (
    <div className={s.wrap}>
      <h1 className={s.h1}>Workshop dashboard</h1>
      <div className={s.chips}>{cards.map(c => <span key={c.respondentId} className="chip selected">{c.name} · {c.role}</span>)}</div>

      {cards.length === 0 && <div className={s.empty}>No concepts yet. Share the brief links and they’ll appear here within a few seconds of submission.</div>}
      <div className={s.grid}>
        {cards.map(c => (
          <div key={c.respondentId} className="card">
            <div className={s.cardH}>{c.concept.hero.headline}</div>
            <p className="muted">{c.concept.hero.sub}</p>
            <div className={s.k}>Scroll structure</div>
            <ol style={{ paddingLeft: 18 }}>{c.concept.scrollStructure.map(x => <li key={x.order}>{x.section}</li>)}</ol>
            <div className={s.k}>Aesthetic</div><div>{c.concept.visualSystem.aesthetic}</div>
            <div className={s.k}>Above-fold priority</div><div>{c.concept.conversionLogic.aboveFoldPriority}</div>
          </div>
        ))}
      </div>

      <div className={s.diff}>
        <h2 className="serif" style={{ fontSize: 20 }}>Diff</h2>
        {!diff && <div className={s.empty}>{cards.length < 2 ? 'Need at least 2 concepts before a diff can be generated.' : 'No diff yet — run it from /admin.'}</div>}
        {diff?.map((it, i) => (
          <div key={i} className={s.diffItem}>
            <span className={`badge badge-${it.type}`}>{it.type}</span>
            <span>{it.text}{it.respondents?.length ? <span className="hint"> — {it.respondents.join(', ')}</span> : null}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
