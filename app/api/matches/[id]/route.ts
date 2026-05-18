import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import {
  requireAdmin,
  internalError,
  isUUID,
  isISODate,
  sanitizeStr,
  sanitizeInt,
  isInEnum,
  MATCH_RESULTS,
  HOME_AWAY,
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
    const updates: Record<string, unknown> = {}

    // date — must be YYYY-MM-DD or null
    if ('date' in b) {
      updates.date = isISODate(b.date) ? b.date : null
    }

    // opponent — max 100 chars
    if ('opponent' in b) {
      updates.opponent = sanitizeStr(b.opponent, 100)
    }

    // home_away — enum
    if ('home_away' in b) {
      updates.home_away = isInEnum(b.home_away, HOME_AWAY) ? b.home_away : null
    }

    // venue — max 200 chars
    if ('venue' in b) {
      updates.venue = sanitizeStr(b.venue, 200)
    }

    // time — max 10 chars (HH:MM)
    if ('time' in b) {
      updates.time = sanitizeStr(b.time, 10)
    }

    // result — enum
    if ('result' in b) {
      updates.result = isInEnum(b.result, MATCH_RESULTS) ? b.result : null
    }

    // goals — non-negative integers, max 99
    if ('goals_for' in b) {
      updates.goals_for = b.goals_for === null ? null : sanitizeInt(b.goals_for, 0, 99)
    }
    if ('goals_against' in b) {
      updates.goals_against = b.goals_against === null ? null : sanitizeInt(b.goals_against, 0, 99)
    }

    // tournament — max 200 chars
    if ('tournament' in b) {
      updates.tournament = sanitizeStr(b.tournament, 200)
    }

    // notes — max 1000 chars
    if ('notes' in b) {
      updates.notes = sanitizeStr(b.notes, 1000)
    }

    // drive_folder_url — must be a valid https URL or null
    if ('drive_folder_url' in b) {
      if (!b.drive_folder_url) {
        updates.drive_folder_url = null
      } else {
        try {
          const parsed = new URL(String(b.drive_folder_url).trim())
          updates.drive_folder_url = parsed.protocol === 'https:' ? parsed.href : null
        } catch {
          updates.drive_folder_url = null
        }
      }
    }

    const admin = createAdminClient()
    const { error } = await admin.from('matches').update(updates).eq('id', id)
    if (error) return internalError(error)

    return NextResponse.json({ success: true })
  } catch (err) {
    return internalError(err)
  }
}
