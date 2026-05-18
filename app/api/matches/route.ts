import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import {
  requireAdmin,
  internalError,
  isISODate,
  sanitizeStr,
  isInEnum,
  MATCH_RESULTS,
  HOME_AWAY,
} from '@/lib/security'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

/** List all matches — admin only */
export async function GET() {
  try {
    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    const admin = createAdminClient()
    const { data, error } = await admin
      .from('matches')
      .select('id, date, opponent, home_away, venue, result, goals_for, goals_against, tournament, time')
      .order('date', { ascending: false })

    if (error) return internalError(error)
    return NextResponse.json(data ?? [])
  } catch (err) {
    return internalError(err)
  }
}

/** Create a new match */
export async function POST(request: Request) {
  try {
    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Cuerpo de solicitud inválido' }, { status: 400 })
    }

    const b = body as Record<string, unknown>

    if (!isISODate(b.date)) {
      return NextResponse.json({ error: 'date debe ser YYYY-MM-DD' }, { status: 400 })
    }

    const opponent = sanitizeStr(b.opponent, 100)
    if (!opponent) {
      return NextResponse.json({ error: 'opponent requerido' }, { status: 400 })
    }

    const home_away = isInEnum(b.home_away, HOME_AWAY) ? b.home_away : 'local'
    const result    = isInEnum(b.result, MATCH_RESULTS) ? b.result : 'pendiente'

    const insertData: Record<string, unknown> = {
      date:     b.date,
      opponent,
      home_away,
      result,
      venue:      sanitizeStr(b.venue, 200),
      time:       sanitizeStr(b.time, 10),
      tournament: sanitizeStr(b.tournament, 200),
      notes:      sanitizeStr(b.notes, 1000),
    }

    const admin = createAdminClient()
    const { data, error } = await admin.from('matches').insert(insertData).select().single()
    if (error) return internalError(error)
    return NextResponse.json(data)
  } catch (err) {
    return internalError(err)
  }
}
