import { NextResponse } from 'next/server'
import { anthropic, MODEL, textOf } from '@/lib/anthropic'
import { buildDiffPrompt, parseDiffResponse } from '@/lib/prompts'
import { createServerClient } from '@/lib/supabase-server'
import type { Concept } from '@/types'

export async function POST(req: Request) {
  try {
    const { sessionId } = (await req.json()) as { sessionId: string }
    if (!sessionId) return NextResponse.json({ error: 'Missing sessionId' }, { status: 400 })

    const sb = createServerClient()
    const { data: rows, error } = await sb
      .from('respondents')
      .select('name, role, concepts(concept_json)')
      .eq('session_id', sessionId)
    if (error) throw error

    const shaped = (rows ?? [])
      .map(r => {
        // The respondents->concepts join can resolve as either an array (one-to-many)
        // or a single object (when concepts.respondent_id is unique). Handle both.
        const rel = (r as { concepts?: { concept_json: Concept }[] | { concept_json: Concept } | null }).concepts
        const node = Array.isArray(rel) ? rel[0] : rel
        const c = node?.concept_json ?? null
        return { name: r.name as string, role: r.role as string, concept: c }
      })
      .filter(r => r.concept)
    if (shaped.length < 2) return NextResponse.json({ error: 'Need at least 2 concepts to diff' }, { status: 400 })

    const msg = await anthropic().messages.create({
      model: MODEL, max_tokens: 1500,
      messages: [{ role: 'user', content: buildDiffPrompt(shaped) }],
    })
    const raw = textOf(msg)
    const items = parseDiffResponse(raw)

    const { error: upErr } = await sb
      .from('diffs')
      .upsert({ session_id: sessionId, items, raw_text: raw }, { onConflict: 'session_id' })
    if (upErr) throw upErr
    await sb.from('sessions').update({ status: 'diffed' }).eq('id', sessionId)

    return NextResponse.json({ diff: { sessionId, items, rawText: raw, generatedAt: new Date().toISOString() } })
  } catch (err) {
    console.error('[/api/diff]', err)
    return NextResponse.json({ error: 'Failed to generate diff' }, { status: 500 })
  }
}
