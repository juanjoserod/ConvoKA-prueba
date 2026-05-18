import { NextResponse } from 'next/server'
import { requireAdmin, internalError } from '@/lib/security'

const LIGA_PRO_API = 'https://api.ligapro.uy/api'
const TIMEOUT_MS   = 12_000
const CLUB_NAME = process.env.CLUB_NAME ?? 'Mi Club'

// Copa de Verano 2026 tournament ID (used in sync-ligapro)
const DEFAULT_TOURNAMENT_ID = 485

interface LigaProPosition {
  name:  string
  pj:    number
  pg:    number
  pe:    number
  pp:    number
  gf:    number
  gc:    number
  pts:   number
  dif:   number
}

interface LigaProGroupFlat {
  id:        number
  name:      string
  positions: LigaProPosition[]
}

interface LigaProApiResponse {
  data: LigaProGroupFlat[]
}

export interface StandingsTeam {
  pos:         number
  team:        string
  pts:         number
  pj:          number
  pg:          number
  pe:          number
  pp:          number
  gf:          number
  gc:          number
  dif:         number
  isOwnClub: boolean
}

export interface StandingsResponse {
  tournamentId: number
  groups: Array<{
    name:  string
    teams: StandingsTeam[]
  }>
  clubGroup: { name: string; teams: StandingsTeam[] } | null
}

async function fetchWithTimeout(url: string): Promise<Response> {
  const ctrl  = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  try {
    return await fetch(url, {
      signal: ctrl.signal,
      cache: 'force-cache',
      next: { revalidate: 300 },
      headers: {
        'Accept':     'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; ClubApp/1.0)',
        'Referer':    'https://www.ligapro.uy/',
      },
    })
  } finally {
    clearTimeout(timer)
  }
}

/**
 * GET /api/ligapro/standings?tournamentId=485
 *
 * Returns standings for a Liga Pro tournament, structured as phases+groups
 * plus a `clubGroup` shortcut with the flat sorted list of the club's group.
 */
export async function GET(request: Request) {
  try {
    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    const { searchParams } = new URL(request.url)
    const idParam = searchParams.get('tournamentId')
    const tournamentId = idParam ? parseInt(idParam, 10) : DEFAULT_TOURNAMENT_ID

    if (isNaN(tournamentId) || tournamentId <= 0) {
      return NextResponse.json({ error: 'tournamentId inválido' }, { status: 400 })
    }

    const res = await fetchWithTimeout(
      `${LIGA_PRO_API}/tournaments/${tournamentId}/positions`,
    )

    if (!res.ok) {
      return NextResponse.json(
        { error: `Liga Pro API devolvió HTTP ${res.status}` },
        { status: 502 },
      )
    }

    const raw: LigaProApiResponse = await res.json()
    const groups = raw?.data ?? []

    const enrichedGroups = groups.map(group => ({
      name:  group.name,
      teams: (group.positions ?? []).map((pos, idx) => ({
        pos:         idx + 1,
        team:        pos.name,
        pts:         pos.pts,
        pj:          pos.pj,
        pg:          pos.pg,
        pe:          pos.pe,
        pp:          pos.pp,
        gf:          pos.gf,
        gc:          pos.gc,
        dif:         (pos.gf ?? 0) - (pos.gc ?? 0),
        isOwnClub: pos.name === CLUB_NAME,
      })),
    }))

    // Find the club's group
    const clubGroup = enrichedGroups.find(g => g.teams.some(t => t.isOwnClub))

    return NextResponse.json({
      tournamentId,
      groups: enrichedGroups,
      clubGroup: clubGroup ?? null,
    })
  } catch (err) {
    return internalError(err)
  }
}
