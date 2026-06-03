import { NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import type { Concept, DiffItem } from '@/types'

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id: sessionId } = await ctx.params
    const sb = createServerClient()
    const { data: rows, error } = await sb
      .from('respondents')
      .select('id, name, role, concepts(concept_json)')
      .eq('session_id', sessionId)
    if (error) throw error

    const cards = ((rows ?? []) as Array<{ id: string; name: string; role: string; concepts?: { concept_json: Concept }[] | { concept_json: Concept } }>)
      .map(r => {
        const rel = r.concepts
        const node = Array.isArray(rel) ? rel[0] : rel
        return { respondentId: r.id, name: r.name, role: r.role, concept: (node?.concept_json ?? null) as Concept | null }
      })
      .filter((c): c is { respondentId: string; name: string; role: string; concept: Concept } => c.concept !== null)

    const { data: diffRow } = await sb.from('diffs').select('items').eq('session_id', sessionId).maybeSingle()
    const diff = (diffRow?.items as DiffItem[] | undefined) ?? null

    return NextResponse.json({ cards, diff })
  } catch (err) {
    console.error('[/api/snapshot]', err)
    return NextResponse.json({ error: 'Failed to load snapshot' }, { status: 500 })
  }
}
