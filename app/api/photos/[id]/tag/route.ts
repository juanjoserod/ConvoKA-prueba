import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requireAdmin, internalError, isUUID } from '@/lib/security'

function adminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

/** GET /api/photos/[id]/tag — list players tagged in this photo */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    const { id } = await params
    if (!isUUID(id)) return NextResponse.json({ error: 'ID inválido' }, { status: 400 })

    const db = adminClient()
    const { data, error } = await db
      .from('photo_players')
      .select('player_id, detected_dorsal, profiles(id, name, nickname, photo_url)')
      .eq('photo_id', id)

    if (error) return internalError(error)
    return NextResponse.json(data ?? [])
  } catch (err) {
    return internalError(err)
  }
}

/** POST /api/photos/[id]/tag — tag a player in this photo */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    const { id: photoId } = await params
    if (!isUUID(photoId)) return NextResponse.json({ error: 'Photo ID inválido' }, { status: 400 })

    let body: unknown
    try { body = await request.json() } catch {
      return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
    }

    const b = body as Record<string, unknown>
    const playerId = typeof b.player_id === 'string' ? b.player_id : ''
    if (!isUUID(playerId)) return NextResponse.json({ error: 'player_id inválido' }, { status: 400 })

    const db = adminClient()
    let { error } = await db
      .from('photo_players')
      .upsert(
        { photo_id: photoId, player_id: playerId, detected_dorsal: null, detection_method: 'manual' },
        { onConflict: 'photo_id,player_id' },
      )

    // Backward compatible fallback for databases that have not run the latest patch yet.
    if (error && error.message.includes('detection_method')) {
      const fallback = await db
        .from('photo_players')
        .upsert(
          { photo_id: photoId, player_id: playerId, detected_dorsal: null },
          { onConflict: 'photo_id,player_id' },
        )
      error = fallback.error
    }

    if (error) return internalError(error)
    return NextResponse.json({ success: true })
  } catch (err) {
    return internalError(err)
  }
}

/** DELETE /api/photos/[id]/tag?player_id=... — remove a player tag */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    const { id: photoId } = await params
    if (!isUUID(photoId)) return NextResponse.json({ error: 'Photo ID inválido' }, { status: 400 })

    const { searchParams } = new URL(request.url)
    const playerId = searchParams.get('player_id') ?? ''
    if (!isUUID(playerId)) return NextResponse.json({ error: 'player_id inválido' }, { status: 400 })

    const db = adminClient()
    const { error } = await db
      .from('photo_players')
      .delete()
      .eq('photo_id', photoId)
      .eq('player_id', playerId)

    if (error) return internalError(error)
    return NextResponse.json({ success: true })
  } catch (err) {
    return internalError(err)
  }
}
