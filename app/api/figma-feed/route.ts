import { NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import { buildFigmaFeed } from '@/lib/figma-mapping'
import type { Concept, DiffItem, SessionStatus } from '@/types'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type',
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS })
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url)
    const sessionId = url.searchParams.get('sessionId')
    const token = url.searchParams.get('token')
    if (!sessionId || !token) {
      return NextResponse.json({ error: 'Missing sessionId or token' }, { status: 400, headers: CORS })
    }

    const sb = createServerClient()
    const { data: tok } = await sb
      .from('invite_tokens')
      .select('id')
      .eq('session_id', sessionId)
      .eq('token', token)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle()
    if (!tok) return NextResponse.json({ error: 'Invalid or expired token' }, { status: 403, headers: CORS })

    const { data: session } = await sb
      .from('sessions').select('id, project_name, status').eq('id', sessionId).single()
    if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404, headers: CORS })

    const { data: rows } = await sb
      .from('respondents')
      .select('id, name, role, layer, concepts(concept_json)')
      .eq('session_id', sessionId)
    const respondents = ((rows ?? []) as Array<{ id: string; name: string; role: string; layer: string; concepts?: { concept_json: Concept }[] | { concept_json: Concept } }>).map(r => {
      const rel = r.concepts
      const node = Array.isArray(rel) ? rel[0] : rel
      return {
        id: r.id, name: r.name, role: r.role, layer: r.layer,
        concept: (node?.concept_json ?? null) as Concept | null,
      }
    })

    const { data: diffRow } = await sb.from('diffs').select('items').eq('session_id', sessionId).maybeSingle()
    const diffItems = (diffRow?.items as DiffItem[] | undefined) ?? null

    const feed = buildFigmaFeed({
      session: { id: session.id, projectName: session.project_name, status: session.status as SessionStatus },
      respondents, diffItems,
    })
    return NextResponse.json(feed, { headers: CORS })
  } catch (err) {
    console.error('[/api/figma-feed]', err)
    return NextResponse.json({ error: 'Failed to build feed' }, { status: 500, headers: CORS })
  }
}
