import { NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id: sessionId } = await ctx.params
    const token = new URL(req.url).searchParams.get('token')
    if (!token) return NextResponse.json({ valid: false, session: null })

    const sb = createServerClient()
    const { data: tok } = await sb
      .from('invite_tokens')
      .select('id, expires_at')
      .eq('session_id', sessionId)
      .eq('token', token)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle()
    if (!tok) return NextResponse.json({ valid: false, session: null })

    const { data: session } = await sb
      .from('sessions')
      .select('id, project_name, created_by, status, min_respondents_for_diff, created_at, updated_at')
      .eq('id', sessionId)
      .single()
    if (!session) return NextResponse.json({ valid: false, session: null })

    const normalized = {
      id: session.id,
      projectName: session.project_name,
      createdBy: session.created_by,
      status: session.status,
      minRespondentsForDiff: session.min_respondents_for_diff,
      createdAt: session.created_at,
      updatedAt: session.updated_at,
    }

    return NextResponse.json({ valid: true, session: normalized })
  } catch (err) {
    console.error('[/api/validate-token]', err)
    return NextResponse.json({ valid: false, session: null })
  }
}
