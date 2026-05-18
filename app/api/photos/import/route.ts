import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { requireAdmin, internalError, isUUID } from '@/lib/security'

const LIGAPRO_API = 'https://api.ligapro.uy'
const MAX_PHOTOS  = 150
const TIMEOUT_MS  = 15_000

// ── Types ─────────────────────────────────────────────────────────────────────

interface LigaProImage {
  id: number
  title: string
  url: string
}

interface LigaProGame {
  local_team_name: string
  visiting_team_name: string
  local_team_result: number | null
  visiting_team_result: number | null
  date: string
}

interface LigaProAlbum {
  data: {
    tournament: string
    game: LigaProGame
    images: LigaProImage[]
  }
}

interface MatchRow {
  id: string
  date: string
  opponent: string
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function adminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

async function fetchJson<T>(url: string, ms = TIMEOUT_MS): Promise<T> {
  const ctrl  = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), ms)
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'Accept':     'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; ClubApp/1.0)',
        'Referer':    'https://www.ligapro.uy/',
        'Origin':     'https://www.ligapro.uy',
      },
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json() as Promise<T>
  } finally {
    clearTimeout(timer)
  }
}

function extractAlbumId(pathname: string): string | null {
  return pathname.match(/\/galeria\/album\/(\d+)/)?.[1] ?? null
}

function normalizeTeamName(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\b(fc|club|cf|futbol club)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

async function inferMatchId(
  db: ReturnType<typeof adminClient>,
  game: LigaProGame | undefined,
): Promise<string | null> {
  if (!game) return null

  const teams = [game.local_team_name, game.visiting_team_name].map(normalizeTeamName)
  const clubSlug = (process.env.CLUB_NAME ?? 'miclub').toLowerCase().replace(/\s+/g, '')
  const opponentName = teams.find((team) => !team.includes(clubSlug)) ?? teams[0]
  const gameDate = game.date.slice(0, 10)

  const { data: matches, error } = await db
    .from('matches')
    .select('id, date, opponent')
    .order('date', { ascending: false })
    .limit(50)

  if (error || !matches) return null

  const exact = (matches as MatchRow[]).find((match) => {
    const normalizedOpponent = normalizeTeamName(match.opponent)
    return match.date === gameDate && (
      normalizedOpponent.includes(opponentName) ||
      opponentName.includes(normalizedOpponent)
    )
  })

  if (exact) return exact.id

  const fuzzy = (matches as MatchRow[]).find((match) => {
    const normalizedOpponent = normalizeTeamName(match.opponent)
    return (
      normalizedOpponent.includes(opponentName) ||
      opponentName.includes(normalizedOpponent)
    )
  })

  return fuzzy?.id ?? null
}

/**
 * Download an image from a URL and upload it to Supabase Storage.
 * Returns the public URL in Supabase, or null on failure.
 */
async function downloadAndUpload(
  db: ReturnType<typeof adminClient>,
  imageUrl: string,
): Promise<string | null> {
  try {
    const ctrl  = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
    let res: Response
    try {
      res = await fetch(imageUrl, {
        signal: ctrl.signal,
        headers: {
          'Referer':    'https://www.ligapro.uy/',
          'User-Agent': 'Mozilla/5.0 (compatible; ClubApp/1.0)',
        },
      })
    } finally {
      clearTimeout(timer)
    }

    if (!res.ok) return null

    const contentType = res.headers.get('content-type') ?? 'image/jpeg'
    const mimeToExt: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png':  'png',
      'image/webp': 'webp',
      'image/gif':  'gif',
    }
    const ext = mimeToExt[contentType.split(';')[0].trim()] ?? 'jpg'
    const path = `ligapro/${Date.now()}_${randomBytes(6).toString('hex')}.${ext}`
    const buffer = await res.arrayBuffer()

    const { error } = await db.storage
      .from('gallery')
      .upload(path, buffer, { contentType, upsert: false })

    if (error) return null

    const { data: { publicUrl } } = db.storage.from('gallery').getPublicUrl(path)
    return publicUrl
  } catch {
    return null
  }
}

// ── Route ─────────────────────────────────────────────────────────────────────

/**
 * POST /api/photos/import
 * Body: { url: string; match_id?: string; category?: string }
 *
 * Fetches the Liga Pro album, downloads each image, re-uploads to Supabase
 * Storage (gallery bucket), then saves the Supabase URLs to the photos table.
 * This ensures photos are permanently hosted and not subject to LigaPro CDN changes.
 */
export async function POST(request: Request) {
  try {
    const { userId, errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    let body: unknown
    try { body = await request.json() } catch {
      return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
    }

    const b = body as Record<string, unknown>

    // ── Validate input ─────────────────────────────────────────────────────
    const rawUrl = typeof b.url === 'string' ? b.url.trim() : ''
    if (!rawUrl) return NextResponse.json({ error: 'URL requerida' }, { status: 400 })

    let pageUrl: URL
    try {
      pageUrl = new URL(rawUrl)
      if (!['ligapro.uy', 'www.ligapro.uy'].includes(pageUrl.hostname)) {
        return NextResponse.json({ error: 'Solo se soportan URLs de ligapro.uy' }, { status: 400 })
      }
    } catch {
      return NextResponse.json({ error: 'URL inválida' }, { status: 400 })
    }

    const albumId = extractAlbumId(pageUrl.pathname)
    if (!albumId) {
      return NextResponse.json(
        { error: 'No se encontró el ID del álbum. Usá una URL como ligapro.uy/galeria/album/26729' },
        { status: 400 },
      )
    }

    const rawMatchId = isUUID(b.match_id) ? String(b.match_id) : null
    const category = typeof b.category === 'string' ? b.category : 'partido'

    // ── 1. Fetch album from Liga Pro API ───────────────────────────────────
    let album: LigaProAlbum
    try {
      album = await fetchJson<LigaProAlbum>(`${LIGAPRO_API}/api/galleries/game/${albumId}`)
    } catch (e) {
      return NextResponse.json(
        { error: `No se pudo obtener el álbum de LigaPro: ${e instanceof Error ? e.message : String(e)}` },
        { status: 502 },
      )
    }

    const images = album?.data?.images ?? []
    if (images.length === 0) {
      return NextResponse.json({ error: 'El álbum no tiene fotos o el ID no existe.' }, { status: 422 })
    }

    const toImport = images.slice(0, MAX_PHOTOS)
    const gameInfo = album.data.game

    const db = adminClient()
    const inferredMatchId = rawMatchId ?? await inferMatchId(db, gameInfo)
    const match_id = inferredMatchId

    // ── 2. Download and re-upload each image to Supabase Storage ──────────
    let imported = 0
    let errors   = 0
    const rows: {
      url: string
      caption: string | null
      category: string
      match_id: string | null
      uploaded_by: string
    }[] = []

    for (const img of toImport) {
      const supabaseUrl = await downloadAndUpload(db, img.url)
      if (!supabaseUrl) {
        errors++
        continue
      }
      rows.push({
        url:         supabaseUrl,
        caption:     img.title || null,
        category,
        match_id,
        uploaded_by: userId,
      })
      imported++
    }

    if (rows.length === 0) {
      return NextResponse.json(
        { error: `No se pudo descargar ninguna imagen del álbum. Errores: ${errors}` },
        { status: 502 },
      )
    }

    // ── 3. Save to photos table ────────────────────────────────────────────
    const { error: dbErr } = await db.from('photos').insert(rows)

    if (dbErr) {
      console.error('[ligapro-import] DB error:', dbErr)
      return NextResponse.json(
        { error: `Error al guardar en la base de datos: ${dbErr.message}` },
        { status: 500 },
      )
    }

    const g = gameInfo
    const matchSummary = g
      ? `${g.local_team_name} ${g.local_team_result ?? '?'} - ${g.visiting_team_result ?? '?'} ${g.visiting_team_name}`
      : `Álbum ${albumId}`

    return NextResponse.json({
      imported,
      errors,
      total:      toImport.length,
      match_info: matchSummary,
    })
  } catch (err) {
    return internalError(err)
  }
}
