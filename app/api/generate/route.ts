import { NextResponse } from 'next/server'
import { anthropic, MODEL, textOf } from '@/lib/anthropic'
import { buildConceptPrompt, parseConceptResponse } from '@/lib/prompts'
import { createServerClient } from '@/lib/supabase-server'
import type { GenerateConceptRequest } from '@/types'

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as GenerateConceptRequest
    const { respondentId, sessionId, answers, name, role, layer } = body
    if (!respondentId || !sessionId || !answers || !name || !role || !layer) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const prompt = buildConceptPrompt(name, role, layer, answers)
    const msg = await anthropic().messages.create({
      model: MODEL,
      max_tokens: 2000,
      messages: [{ role: 'user', content: prompt }],
    })
    const concept = parseConceptResponse(textOf(msg))

    const sb = createServerClient()
    const { error: upsertErr } = await sb
      .from('concepts')
      .upsert(
        { respondent_id: respondentId, session_id: sessionId, concept_json: concept, raw_text: concept.rawText },
        { onConflict: 'respondent_id' }
      )
    if (upsertErr) throw upsertErr

    const { count } = await sb
      .from('concepts')
      .select('id', { count: 'exact', head: true })
      .eq('session_id', sessionId)
    const { data: session } = await sb
      .from('sessions')
      .select('min_respondents_for_diff,status')
      .eq('id', sessionId)
      .single()
    if (session && (count ?? 0) >= session.min_respondents_for_diff && session.status === 'collecting') {
      await sb.from('sessions').update({ status: 'ready_to_diff' }).eq('id', sessionId)
    }

    return NextResponse.json({ concept })
  } catch (err) {
    console.error('[/api/generate]', err)
    return NextResponse.json({ error: 'Failed to generate concept' }, { status: 500 })
  }
}
