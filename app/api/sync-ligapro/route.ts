import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requireAdmin, internalError } from '@/lib/security'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

const LIGA_PRO_API = 'https://api.ligapro.uy/api'
const DEFAULT_TOURNAMENT_ID = 485
const CLUB_NAME = process.env.CLUB_NAME ?? 'Mi Club'

interface LigaProGame {
  id: number
  local_team_name: string
  local_team_logo?: string
  local_team_result: number | null
  visiting_team_name: string
  visiting_team_logo?: string
  visiting_team_result: number | null
  date: string // "DD/MM/YYYY"
  hour: string
  stadium: string
}

interface LigaProGroupweek {
  id: number
  name: string
  date: string
  order: number
}

function parseDate(ddmmyyyy: string): string {
  const [d, m, y] = ddmmyyyy.split('/')
  const date = new Date(parseInt(y), parseInt(m) - 1, parseInt(d))
  // All matches are on Mondays — LigaPro API sometimes returns Sunday dates
  if (date.getDay() === 0) {
    date.setDate(date.getDate() + 1)
  }
  const yy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}

function determineResult(game: LigaProGame, isLocal: boolean): 'ganado' | 'perdido' | 'empate' | 'pendiente' {
  if (game.local_team_result === null || game.visiting_team_result === null) return 'pendiente'
  const ourGoals = isLocal ? game.local_team_result : game.visiting_team_result
  const theirGoals = isLocal ? game.visiting_team_result : game.local_team_result
  if (ourGoals > theirGoals) return 'ganado'
  if (ourGoals < theirGoals) return 'perdido'
  return 'empate'
}

export async function POST(request: Request) {
  try {
    // Verificar que es admin
    const supabase = await createServerClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
    if (profile?.role !== 'admin') return NextResponse.json({ error: 'Sin permisos' }, { status: 403 })

    let body: { tournamentId?: number; tournamentName?: string } = {}
    try { body = await request.json() } catch { /* empty body is fine */ }

    const tournamentId = body.tournamentId ?? DEFAULT_TOURNAMENT_ID
    const tournamentName = body.tournamentName ?? 'Copa de Verano'

    const adminClient = createAdminClient()

    // 1. Obtener la temporada activa
    const { data: season } = await adminClient
      .from('seasons')
      .select('id')
      .eq('active', true)
      .single()

    if (!season) {
      return NextResponse.json({ error: 'No active season found' }, { status: 400 })
    }

    // 2. Traer todas las jornadas del torneo
    const gwRes = await fetch(`${LIGA_PRO_API}/tournaments/${tournamentId}/groupweeks`)
    const gwData: { data: LigaProGroupweek[] } = await gwRes.json()

    let synced = 0
    let errors = 0

    // 3. Para cada jornada, traer partidos
    for (const gw of gwData.data) {
      const gamesRes = await fetch(
        `${LIGA_PRO_API}/tournaments/${tournamentId}/games?filter[groupweek][0]=${gw.id}`
      )
      const gamesData: { data: LigaProGame[] } = await gamesRes.json()

      // 4. Filtrar solo partidos del club
      const ourGames = gamesData.data.filter(
        g => g.local_team_name === CLUB_NAME || g.visiting_team_name === CLUB_NAME
      )

      for (const game of ourGames) {
        const isLocal = game.local_team_name === CLUB_NAME
        const opponent = isLocal ? game.visiting_team_name : game.local_team_name
        const goalsFor = isLocal ? game.local_team_result : game.visiting_team_result
        const goalsAgainst = isLocal ? game.visiting_team_result : game.local_team_result
        const result = determineResult(game, isLocal)
        const date = parseDate(game.date)

        const opponentLogo = isLocal
          ? (game.visiting_team_logo ?? null)
          : (game.local_team_logo ?? null)

        const matchData = {
          season_id: season.id,
          date,
          time: game.hour !== '00:00' ? game.hour : null,
          venue: game.stadium.trim() || null,
          opponent,
          home_away: isLocal ? 'local' : 'visitante',
          goals_for: goalsFor,
          goals_against: goalsAgainst,
          result,
          tournament: tournamentName,
          notes: gw.name,
          opponent_logo: opponentLogo,
        }

        // Upsert por fecha + rival para evitar duplicados
        let { error } = await adminClient
          .from('matches')
          .upsert(matchData, {
            onConflict: 'date,opponent',
            ignoreDuplicates: false,
          })

        if (error?.code === 'PGRST204' && error.message?.includes('opponent_logo')) {
          // Columna opponent_logo aún no existe (migración pendiente) — reintentar sin ella
          const { opponent_logo: _ignored, ...matchDataWithoutLogo } = matchData
          const retry = await adminClient
            .from('matches')
            .upsert(matchDataWithoutLogo, {
              onConflict: 'date,opponent',
              ignoreDuplicates: false,
            })
          error = retry.error
        }

        if (error) {
          console.error('Error upserting match:', error)
          errors++
        } else {
          synced++
        }
      }
    }

    return NextResponse.json({
      success: true,
      synced,
      errors,
      message: `Sincronizados ${synced} partidos — ${tournamentName}`,
    })
  } catch (err) {
    return internalError(err)
  }
}

// GET para ver el estado (requiere admin — evitar SSRF proxy no autenticado)
export async function GET() {
  const { errorResponse } = await requireAdmin()
  if (errorResponse) return errorResponse

  try {
    const gwRes = await fetch(`${LIGA_PRO_API}/tournaments/${DEFAULT_TOURNAMENT_ID}/groupweeks`)
    const gwData: { data: LigaProGroupweek[] } = await gwRes.json()

    const posRes = await fetch(`${LIGA_PRO_API}/tournaments/${DEFAULT_TOURNAMENT_ID}/positions`)
    const posData = await posRes.json()

    // Buscar el club en las posiciones
    let clubPosition = null
    let groupName = null
    for (const group of posData.data ?? []) {
      const found = group.positions?.find(
        (p: { name: string }) => p.name === CLUB_NAME
      )
      if (found) {
        clubPosition = found
        groupName = group.name
        break
      }
    }

    return NextResponse.json({
      tournament: DEFAULT_TOURNAMENT_ID,
      groupweeks: gwData.data.length,
      club: clubPosition ? { ...clubPosition, group: groupName } : null,
    })
  } catch (err) {
    return internalError(err)
  }
}
