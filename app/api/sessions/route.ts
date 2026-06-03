import { NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase-server'

export async function POST(req: Request) {
  try {
    const { projectName, createdBy, emails, minRespondents } =
      (await req.json()) as { projectName: string; createdBy: string; emails: string[]; minRespondents?: number }
    if (!projectName || !createdBy || !Array.isArray(emails) || emails.length === 0) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }
    const sb = createServerClient()
    const { data: session, error } = await sb
      .from('sessions')
      .insert({ project_name: projectName, created_by: createdBy, min_respondents_for_diff: minRespondents ?? 2 })
      .select('*')
      .single()
    if (error) throw error

    const { data: tokens, error: tErr } = await sb
      .from('invite_tokens')
      .insert(emails.map(email => ({ session_id: session.id, email })))
      .select('email, token')
    if (tErr) throw tErr

    const base = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
    const links = (tokens ?? []).map(t => ({ email: t.email, url: `${base}/brief/${session.id}?token=${t.token}` }))
    return NextResponse.json({ session, links })
  } catch (err) {
    console.error('[/api/sessions]', err)
    return NextResponse.json({ error: 'Failed to create session' }, { status: 500 })
  }
}

export async function GET() {
  try {
    const sb = createServerClient()
    const { data, error } = await sb
      .from('sessions')
      .select('id, project_name, created_by, status, min_respondents_for_diff, created_at, respondents(count)')
      .order('created_at', { ascending: false })
    if (error) throw error
    const sessions = (data ?? []).map(r => ({
      ...r,
      respondentCount: (r as { respondents?: { count: number }[] }).respondents?.[0]?.count ?? 0,
    }))
    return NextResponse.json({ sessions })
  } catch (err) {
    console.error('[/api/sessions]', err)
    return NextResponse.json({ error: 'Failed to list sessions' }, { status: 500 })
  }
}
