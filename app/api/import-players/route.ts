import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { requireAdmin, internalError } from '@/lib/security'
import { splitPlayers, parsePlayer } from '@/lib/player-parser'

// Safety cap on import text size (approx 50 players × 600 chars each)
const MAX_TEXT_BYTES = 30_000

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

export async function POST(request: Request) {
  try {
    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Cuerpo de solicitud inválido' }, { status: 400 })
    }

    const { text } = body as Record<string, unknown>

    if (typeof text !== 'string' || !text.trim()) {
      return NextResponse.json({ error: 'No hay texto para importar' }, { status: 400 })
    }

    // Guard against oversized payloads (DoS)
    if (Buffer.byteLength(text, 'utf8') > MAX_TEXT_BYTES) {
      return NextResponse.json(
        { error: `El texto supera el límite de ${MAX_TEXT_BYTES / 1000} KB` },
        { status: 400 },
      )
    }

    const adminClient = createAdminClient()
    const blocks = splitPlayers(text)
    const results: { name: string; status: string; error?: string; parsed?: unknown }[] = []

    for (const block of blocks) {
      const player = parsePlayer(block)

      if (!player.name) {
        results.push({ name: '(sin nombre)', status: 'skipped', error: 'No se encontró nombre' })
        continue
      }

      const safeName = player.name.toLowerCase().replace(/\s+/g, '.').replace(/[^a-z0-9.]/g, '')
      const playerEmail = player.email ||
        `${safeName}.${Date.now()}@miclub.temp`

      // Generate a strong random password — never shown to anyone
      const password = randomBytes(24).toString('base64url') + 'Aa1!'

      const { data: authData, error: authError } =
        await adminClient.auth.admin.createUser({
          email: playerEmail,
          password,
          email_confirm: true,
          user_metadata: { name: player.name },
        })

      if (authError || !authData?.user) {
        // Don't surface Supabase internal message — just flag as error
        results.push({ name: player.name, status: 'error', error: 'Error al crear usuario' })
        continue
      }

      const profileData: Record<string, unknown> = {
        name: player.name,
        role: 'jugador',
      }
      const fields = [
        'phone', 'dorsal', 'position', 'height_cm',
        'birth_date', 'mutualista', 'emergency_contact', 'notes',
      ]
      for (const f of fields) {
        const val = (player as Record<string, unknown>)[f]
        if (val !== undefined) profileData[f] = val
      }

      const { error: profileError } = await adminClient
        .from('profiles')
        .update(profileData)
        .eq('id', authData.user.id)

      if (profileError) {
        results.push({ name: player.name, status: 'error', error: 'Error al guardar perfil' })
      } else {
        results.push({ name: player.name, status: 'created', parsed: player })
      }
    }

    const created = results.filter(r => r.status === 'created').length
    const errors  = results.filter(r => r.status === 'error').length

    return NextResponse.json({
      success: true,
      created,
      errors,
      results,
      message: `${created} jugador${created !== 1 ? 'es' : ''} importado${created !== 1 ? 's' : ''}${errors > 0 ? `, ${errors} con errores` : ''}`,
    })
  } catch (err) {
    return internalError(err)
  }
}
