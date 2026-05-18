import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requireAdmin, internalError, isUUID, sanitizeInt } from '@/lib/security'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

const MAX_PLAYERS = 30 // sanity cap on array size

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: matchId } = await params

    if (!isUUID(matchId)) {
      return NextResponse.json({ error: 'ID de partido inválido' }, { status: 400 })
    }

    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Cuerpo de solicitud inválido' }, { status: 400 })
    }

    const { players } = body as { players?: unknown }

    if (!Array.isArray(players)) {
      return NextResponse.json({ error: 'players debe ser un array' }, { status: 400 })
    }

    if (players.length > MAX_PLAYERS) {
      return NextResponse.json(
        { error: `Demasiados jugadores (máx. ${MAX_PLAYERS})` },
        { status: 400 },
      )
    }

    // Validate + sanitise each player entry
    const toInsert: {
      match_id: string
      player_id: string
      played: boolean
      goals: number
      assists: number
      yellow_cards: number
      red_cards: number
    }[] = []

    for (const p of players) {
      if (typeof p !== 'object' || p === null) continue

      const entry = p as Record<string, unknown>

      if (!isUUID(entry.player_id)) continue   // skip malformed entries silently
      if (!entry.played) continue              // only insert players who actually played

      toInsert.push({
        match_id:     matchId,
        player_id:    entry.player_id as string,
        played:       true,
        goals:        sanitizeInt(entry.goals,        0, 99) ?? 0,
        assists:      sanitizeInt(entry.assists,      0, 99) ?? 0,
        yellow_cards: sanitizeInt(entry.yellow_cards, 0, 10) ?? 0,
        red_cards:    sanitizeInt(entry.red_cards,    0, 2)  ?? 0,
      })
    }

    const admin = createAdminClient()

    // Delete existing stats for this match first
    await admin.from('match_stats').delete().eq('match_id', matchId)

    if (toInsert.length > 0) {
      const { error } = await admin.from('match_stats').insert(toInsert)
      if (error) return internalError(error)
    }

    return NextResponse.json({ success: true, count: toInsert.length })
  } catch (err) {
    return internalError(err)
  }
}
