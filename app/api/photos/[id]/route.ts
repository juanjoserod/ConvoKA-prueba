import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requireAdmin, internalError, isUUID, sanitizeStr, sanitizeInt } from '@/lib/security'

const CATEGORIES = ['partido', 'entrenamiento', 'evento', 'institucional'] as const

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

/** PATCH - update sort_order, caption, or category for a single photo */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    const { id } = await params
    if (!isUUID(id)) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 })
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Cuerpo de solicitud inválido' }, { status: 400 })
    }

    const b = body as Record<string, unknown>
    const updates: Record<string, unknown> = {}

    if ('sort_order' in b) {
      const order = sanitizeInt(b.sort_order, -999999, 999999)
      if (order === null) {
        return NextResponse.json({ error: 'sort_order inválido' }, { status: 400 })
      }
      updates.sort_order = order
    }

    if ('caption' in b) {
      updates.caption = sanitizeStr(b.caption, 300)
    }

    if ('category' in b) {
      if (!CATEGORIES.includes(b.category as (typeof CATEGORIES)[number])) {
        return NextResponse.json({ error: 'Categoría inválida' }, { status: 400 })
      }
      updates.category = String(b.category)
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No hay campos para actualizar' }, { status: 400 })
    }

    const admin = createAdminClient()
    const { data, error } = await admin
      .from('photos')
      .update(updates)
      .eq('id', id)
      .select()
      .single()

    if (error) return internalError(error)
    if (!data) return NextResponse.json({ error: 'Foto no encontrada' }, { status: 404 })

    return NextResponse.json(data)
  } catch (err) {
    return internalError(err)
  }
}

/** DELETE - delete a photo by ID */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    const { id } = await params
    if (!isUUID(id)) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 })
    }

    const admin = createAdminClient()

    // Fetch URL first to attempt storage cleanup
    const { data: photo } = await admin.from('photos').select('url').eq('id', id).single()

    const { error } = await admin.from('photos').delete().eq('id', id)
    if (error) return internalError(error)

    // Best-effort: remove from Supabase storage if hosted there
    if (photo?.url) {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
      if (photo.url.includes(supabaseUrl)) {
        const filePath = photo.url.split('/gallery/')[1]
        if (filePath) {
          await admin.storage.from('gallery').remove([filePath])
        }
      }
    }

    return NextResponse.json({ success: true })
  } catch (err) {
    return internalError(err)
  }
}
