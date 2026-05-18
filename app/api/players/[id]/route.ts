import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import {
  requireAdmin,
  internalError,
  isUUID,
  isISODate,
  sanitizeStr,
  sanitizeInt,
  sanitizeNumber,
  isInEnum,
  POSITIONS,
  JERSEY_SIZES,
  DOMINANT_FEET,
} from '@/lib/security'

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
    const updateData: Record<string, unknown> = {}

    if ('name' in b)       updateData.name             = sanitizeStr(b.name, 150)
    if ('nickname' in b)   updateData.nickname          = sanitizeStr(b.nickname, 60)
    if ('phone' in b)      updateData.phone             = sanitizeStr(b.phone, 30)
    if ('emergency_contact' in b) updateData.emergency_contact = sanitizeStr(b.emergency_contact, 150)
    if ('emergency_phone' in b)   updateData.emergency_phone   = sanitizeStr(b.emergency_phone, 30)
    if ('mutualista' in b) updateData.mutualista        = sanitizeStr(b.mutualista, 150)
    if ('notes' in b)      updateData.notes             = sanitizeStr(b.notes, 1000)

    if ('position' in b) {
      updateData.position = isInEnum(b.position, POSITIONS) ? b.position : null
    }
    if ('jersey_size' in b) {
      updateData.jersey_size = isInEnum(b.jersey_size, JERSEY_SIZES) ? b.jersey_size : null
    }
    if ('dominant_foot' in b) {
      updateData.dominant_foot = isInEnum(b.dominant_foot, DOMINANT_FEET) ? b.dominant_foot : null
    }

    if ('birth_date' in b) {
      updateData.birth_date = isISODate(b.birth_date) ? b.birth_date : null
    }

    if ('dorsal' in b) {
      updateData.dorsal = b.dorsal === null ? null : sanitizeInt(b.dorsal, 0, 99)
    }
    if ('height_cm' in b) {
      updateData.height_cm = b.height_cm === null ? null : sanitizeInt(b.height_cm, 100, 250)
    }
    if ('weight_kg' in b) {
      updateData.weight_kg = b.weight_kg === null ? null : sanitizeNumber(b.weight_kg, 30, 200)
    }

    if ('fichaje_pago' in b) {
      updateData.fichaje_pago = b.fichaje_pago === true || b.fichaje_pago === 'true'
    }

    // Allow setting photo_url directly (e.g., picking from gallery)
    if ('photo_url' in b) {
      if (b.photo_url === null || b.photo_url === '') {
        updateData.photo_url = null
      } else if (typeof b.photo_url === 'string') {
        try {
          const parsed = new URL(b.photo_url)
          if (['https:', 'http:'].includes(parsed.protocol)) {
            updateData.photo_url = parsed.href
          }
        } catch { /* invalid URL — ignore */ }
      }
    }

    const adminClient = createAdminClient()
    const { error } = await adminClient.from('profiles').update(updateData).eq('id', id)
    if (error) return internalError(error)

    return NextResponse.json({ success: true })
  } catch (err) {
    return internalError(err)
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params

    if (!isUUID(id)) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 })
    }

    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    const adminClient = createAdminClient()

    const { data: profile } = await adminClient
      .from('profiles')
      .select('photo_url')
      .eq('id', id)
      .single()

    const { error: deleteAuthError } = await adminClient.auth.admin.deleteUser(id)
    if (deleteAuthError) return internalError(deleteAuthError)

    if (profile?.photo_url?.includes('/player-photos/')) {
      const filePath = profile.photo_url.split('/player-photos/')[1]?.split('?')[0]
      if (filePath) {
        await adminClient.storage.from('player-photos').remove([filePath])
      }
    }

    return NextResponse.json({ success: true })
  } catch (err) {
    return internalError(err)
  }
}
