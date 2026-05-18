import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requireAdmin, internalError, isUUID, sanitizeStr } from '@/lib/security'

const ALLOWED_BADGES = ['Club', 'Torneo', 'Plantel', 'Pagos', 'Galería', 'Aviso'] as const

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params

    if (!isUUID(id)) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 })
    }

    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Cuerpo de solicitud inválido' }, { status: 400 })
    }

    const b = body as Record<string, unknown>
    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    }

    if ('title' in b) {
      const title = sanitizeStr(b.title, 200)
      if (!title) return NextResponse.json({ error: 'Título requerido' }, { status: 400 })
      updates.title = title
    }

    if ('content' in b) updates.content = sanitizeStr(b.content, 10_000)

    if ('badge' in b) {
      updates.badge =
        typeof b.badge === 'string' &&
        (ALLOWED_BADGES as readonly string[]).includes(b.badge)
          ? b.badge
          : 'Club'
    }

    if ('image_url' in b) {
      if (!b.image_url) {
        updates.image_url = null
      } else {
        try {
          const parsed = new URL(String(b.image_url).trim())
          updates.image_url = parsed.protocol === 'https:' ? parsed.href : null
        } catch {
          updates.image_url = null
        }
      }
    }

    const admin = createAdminClient()
    const { error } = await admin.from('news').update(updates).eq('id', id)
    if (error) return internalError(error)

    return NextResponse.json({ success: true })
  } catch (err) {
    return internalError(err)
  }
}

export async function DELETE(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params

    if (!isUUID(id)) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 })
    }

    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    const admin = createAdminClient()
    const { error } = await admin.from('news').delete().eq('id', id)
    if (error) return internalError(error)

    return NextResponse.json({ success: true })
  } catch (err) {
    return internalError(err)
  }
}
