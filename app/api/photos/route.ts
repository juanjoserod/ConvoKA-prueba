import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { requireAdmin, internalError, isUUID, sanitizeStr } from '@/lib/security'

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const MAX_SIZE = 15 * 1024 * 1024 // 15 MB
const CATEGORIES = ['partido', 'entrenamiento', 'evento', 'institucional'] as const

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

function getStoragePath(url: string | null | undefined): string | null {
  if (!url) return null

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
  if (!supabaseUrl || !url.includes(supabaseUrl)) return null

  return url.split('/gallery/')[1] ?? null
}

function sortPhotosByEventDate<T extends { uploaded_at: string; sort_order?: number; match?: { date?: string | null } | null }>(photos: T[]) {
  return [...photos].sort((a, b) => {
    const aDate = a.match?.date ? new Date(`${a.match.date}T12:00:00`).getTime() : new Date(a.uploaded_at).getTime()
    const bDate = b.match?.date ? new Date(`${b.match.date}T12:00:00`).getTime() : new Date(b.uploaded_at).getTime()
    if (bDate !== aDate) return bDate - aDate

    const orderDiff = (a.sort_order ?? 0) - (b.sort_order ?? 0)
    if (orderDiff !== 0) return orderDiff

    return new Date(b.uploaded_at).getTime() - new Date(a.uploaded_at).getTime()
  })
}

function normalisePhotoRelations<
  T extends {
    match?: Array<{ date?: string | null }> | { date?: string | null } | null
    photo_players?: Array<{
      detected_dorsal?: number | null
      profiles?: Array<{ id: string; name: string; nickname: string | null; photo_url: string | null }> | { id: string; name: string; nickname: string | null; photo_url: string | null } | null
    }>
  },
>(photo: T): T & {
  match: { date?: string | null } | null
  photo_players: Array<{
    detected_dorsal?: number | null
    profiles: { id: string; name: string; nickname: string | null; photo_url: string | null } | null
  }>
} {
  return {
    ...photo,
    match: Array.isArray(photo.match) ? (photo.match[0] ?? null) : (photo.match ?? null),
    photo_players: (photo.photo_players ?? []).map((tag) => ({
      ...tag,
      profiles: Array.isArray(tag.profiles) ? (tag.profiles[0] ?? null) : (tag.profiles ?? null),
    })),
  }
}

/** Upload a photo file OR register a Google Drive / external URL */
export async function POST(request: Request) {
  try {
    const { userId, errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    const contentType = request.headers.get('content-type') ?? ''

    // ── A. File upload (multipart/form-data) ────────────────────────────────
    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData()
      const file = formData.get('file') as File | null
      if (!file) return NextResponse.json({ error: 'No se recibió archivo' }, { status: 400 })

      if (!ALLOWED_TYPES.includes(file.type)) {
        return NextResponse.json(
          { error: 'Tipo de archivo no permitido. Solo JPEG, PNG, WebP o GIF.' },
          { status: 400 },
        )
      }
      if (file.size > MAX_SIZE) {
        return NextResponse.json({ error: 'El archivo supera el límite de 15 MB.' }, { status: 400 })
      }

      const rawMatchId = formData.get('match_id')
      const match_id   = rawMatchId && isUUID(String(rawMatchId)) ? String(rawMatchId) : null
      const caption    = sanitizeStr(formData.get('caption'), 300)
      const category   = CATEGORIES.includes(formData.get('category') as (typeof CATEGORIES)[number])
        ? String(formData.get('category'))
        : 'partido'

      const ext  = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[file.type] ?? 'jpg'
      const path = `${Date.now()}_${randomBytes(8).toString('hex')}.${ext}`
      const buffer = await file.arrayBuffer()

      const admin = createAdminClient()
      const { error: uploadError } = await admin.storage
        .from('gallery')
        .upload(path, buffer, { contentType: file.type, upsert: false })

      if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 })

      const { data: { publicUrl } } = admin.storage.from('gallery').getPublicUrl(path)

      const { data, error: dbError } = await admin
        .from('photos')
        .insert({ url: publicUrl, caption, match_id, category, uploaded_by: userId })
        .select()
        .single()

      if (dbError) return internalError(dbError)
      return NextResponse.json(data)
    }

    // ── B. Drive / external URL (application/json) ───────────────────────────
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Cuerpo de solicitud inválido' }, { status: 400 })
    }

    const b = body as Record<string, unknown>

    // Validate the URL
    const rawUrl = typeof b.url === 'string' ? b.url.trim() : ''
    if (!rawUrl) return NextResponse.json({ error: 'URL requerida' }, { status: 400 })

    let validUrl: string
    try {
      const parsed = new URL(rawUrl)
      if (!['https:', 'http:'].includes(parsed.protocol)) {
        return NextResponse.json({ error: 'URL debe ser https o http' }, { status: 400 })
      }
      validUrl = parsed.href
    } catch {
      return NextResponse.json({ error: 'URL inválida' }, { status: 400 })
    }

    const match_id = isUUID(b.match_id) ? String(b.match_id) : null
    const caption  = sanitizeStr(b.caption, 300)
    const category = CATEGORIES.includes(b.category as (typeof CATEGORIES)[number])
      ? String(b.category)
      : 'partido'

    const admin = createAdminClient()
    const { data, error: dbError } = await admin
      .from('photos')
      .insert({ url: validUrl, caption, match_id, category, uploaded_by: userId })
      .select()
      .single()

    if (dbError) return internalError(dbError)
    return NextResponse.json(data)
  } catch (err) {
    return internalError(err)
  }
}

/** List all photos (paginated, newest first) */
export async function GET(request: Request) {
  try {
    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    const { searchParams } = new URL(request.url)
    const page       = Math.max(1, parseInt(searchParams.get('page') ?? '1'))
    const rawLimit   = parseInt(searchParams.get('limit') ?? '200')
    const fetchAll   = rawLimit <= 0  // limit=0 or limit=-1 → no pagination cap
    const limit      = fetchAll ? 500 : Math.min(500, rawLimit)
    const from       = (page - 1) * limit

    const admin = createAdminClient()

    let query = admin
      .from('photos')
      .select('id, url, caption, category, match_id, uploaded_at, sort_order, match:matches(id, date, opponent), photo_players(detected_dorsal, profiles(id, name, nickname, photo_url))', { count: 'exact' })
      .order('sort_order', { ascending: true })
      .order('uploaded_at', { ascending: false })

    if (!fetchAll) {
      query = query.range(from, from + limit - 1)
    }

    const { data, error, count } = await query

    if (error) return internalError(error)
    const photos = (data ?? []).map((photo) => normalisePhotoRelations(photo))
    return NextResponse.json({ photos: sortPhotosByEventDate(photos), total: count })
  } catch (err) {
    return internalError(err)
  }
}

/** Delete a photo */
export async function DELETE(request: Request) {
  try {
    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id') ?? ''
    const matchId = searchParams.get('match_id') ?? ''
    const category = searchParams.get('category') ?? ''
    const withoutMatch = searchParams.get('without_match') === 'true'

    const deletingSingle = isUUID(id)
    const deletingByMatch = isUUID(matchId)
    const deletingByCategory = CATEGORIES.includes(category as (typeof CATEGORIES)[number])

    if (!deletingSingle && !deletingByMatch && !deletingByCategory) {
      return NextResponse.json({ error: 'Parámetros inválidos' }, { status: 400 })
    }

    const admin = createAdminClient()

    if (deletingSingle) {
      const { data: photo } = await admin.from('photos').select('url').eq('id', id).single()

      const { error } = await admin.from('photos').delete().eq('id', id)
      if (error) return internalError(error)

      const filePath = getStoragePath(photo?.url)
      if (filePath) {
        await admin.storage.from('gallery').remove([filePath])
      }

      return NextResponse.json({ success: true, deleted: 1 })
    }

    let selectQuery = admin.from('photos').select('id, url')
    let deleteQuery = admin.from('photos').delete()

    if (deletingByMatch) {
      selectQuery = selectQuery.eq('match_id', matchId)
      deleteQuery = deleteQuery.eq('match_id', matchId)
    } else {
      selectQuery = selectQuery.eq('category', category)
      deleteQuery = deleteQuery.eq('category', category)

      if (withoutMatch) {
        selectQuery = selectQuery.is('match_id', null)
        deleteQuery = deleteQuery.is('match_id', null)
      }
    }

    const { data: photosToDelete, error: selectError } = await selectQuery
    if (selectError) return internalError(selectError)
    if (!photosToDelete?.length) {
      return NextResponse.json({ error: 'No se encontraron fotos para eliminar' }, { status: 404 })
    }

    const { error } = await deleteQuery
    if (error) return internalError(error)

    const filePaths = photosToDelete
      .map((photo) => getStoragePath(photo.url))
      .filter((path): path is string => Boolean(path))

    if (filePaths.length > 0) {
      await admin.storage.from('gallery').remove(filePaths)
    }

    return NextResponse.json({ success: true, deleted: photosToDelete.length })
  } catch (err) {
    return internalError(err)
  }
}
