import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  DOMINANT_FEET,
  JERSEY_SIZES,
  POSITIONS,
  internalError,
  isISODate,
  isInEnum,
  sanitizeInt,
  sanitizeNumber,
  sanitizeStr,
} from '@/lib/security'

export async function PATCH(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Cuerpo de solicitud inválido' }, { status: 400 })
    }

    const b = body as Record<string, unknown>
    const updateData: Record<string, unknown> = {}

    if ('name' in b) updateData.name = sanitizeStr(b.name, 150)
    if ('nickname' in b) updateData.nickname = sanitizeStr(b.nickname, 60)
    if ('phone' in b) updateData.phone = sanitizeStr(b.phone, 30)
    if ('emergency_contact' in b) updateData.emergency_contact = sanitizeStr(b.emergency_contact, 150)
    if ('emergency_phone' in b) updateData.emergency_phone = sanitizeStr(b.emergency_phone, 30)
    if ('mutualista' in b) updateData.mutualista = sanitizeStr(b.mutualista, 150)
    if ('notes' in b) updateData.notes = sanitizeStr(b.notes, 1000)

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
    if ('photo_url' in b) {
      if (b.photo_url === null || b.photo_url === '') {
        updateData.photo_url = null
      } else if (typeof b.photo_url === 'string') {
        try {
          const parsed = new URL(b.photo_url)
          if (['https:', 'http:'].includes(parsed.protocol)) {
            updateData.photo_url = parsed.href
          }
        } catch {
          updateData.photo_url = null
        }
      }
    }

    const { error } = await supabase.from('profiles').update(updateData).eq('id', user.id)
    if (error) return internalError(error)

    return NextResponse.json({ success: true })
  } catch (err) {
    return internalError(err)
  }
}
