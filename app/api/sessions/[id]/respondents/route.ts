import { NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'
import type { Answers, Layer } from '@/types'

interface Body { name: string; role: string; layer: Layer; answers: Answers; token: string }

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id: sessionId } = await ctx.params
    const { name, role, layer, answers, token } = (await req.json()) as Body
    if (!name || !role || !layer || !token) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const sb = createServerClient()
    const { data: tok } = await sb
      .from('invite_tokens')
      .select('id')
      .eq('session_id', sessionId)
      .eq('token', token)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle()
    if (!tok) return NextResponse.json({ error: 'Invalid or expired token' }, { status: 403 })

    const { data: row, error } = await sb
      .from('respondents')
      .insert({ session_id: sessionId, name, role, layer, answers })
      .select('id')
      .single()
    if (error) throw error

    // NOTE: token left unused on purpose (allow re-submission on error). To block
    // resubmission, set invite_tokens.used = true here.
    return NextResponse.json({ respondentId: row.id })
  } catch (err) {
    console.error('[/api/respondents]', err)
    return NextResponse.json({ error: 'Failed to save respondent' }, { status: 500 })
  }
}
