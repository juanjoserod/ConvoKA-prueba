import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { requireAdmin, internalError, sanitizeStr } from '@/lib/security'

/** GET /api/players — list all active players (id, name, nickname) */
export async function GET() {
  try {
    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    const admin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { autoRefreshToken: false, persistSession: false } },
    )
    const { data, error } = await admin
      .from('profiles')
      .select('id, name, nickname')
      .eq('role', 'jugador')
      .order('name')
    if (error) return internalError(error)
    return NextResponse.json(data ?? [])
  } catch (err) {
    return internalError(err)
  }
}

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

    const b = body as Record<string, unknown>

    const name = sanitizeStr(b.name, 150)
    if (!name) {
      return NextResponse.json({ error: 'El nombre es requerido' }, { status: 400 })
    }

    const email = sanitizeStr(b.email, 254)?.toLowerCase()
    if (!email) {
      return NextResponse.json({ error: 'El email del jugador es requerido para crear su acceso' }, { status: 400 })
    }

    const adminClient = createAdminClient()

    // Generate a strong random password — never shown to the player
    const password = randomBytes(24).toString('base64url') + 'Aa1!'

    const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name },
    })

    if (authError || !authData?.user) {
      return internalError(authError)
    }

    const allowedFields = [
      'nickname', 'position', 'dorsal', 'birth_date', 'height_cm',
      'weight_kg', 'mutualista', 'phone', 'emergency_contact',
      'emergency_phone', 'jersey_size', 'dominant_foot', 'notes',
    ]

    const profileData: Record<string, unknown> = { name, role: 'jugador' }
    for (const f of allowedFields) {
      if (b[f] !== undefined && b[f] !== '' && b[f] !== null) {
        profileData[f] = b[f]
      }
    }

    const { error: profileError } = await adminClient
      .from('profiles')
      .update(profileData)
      .eq('id', authData.user.id)

    if (profileError) return internalError(profileError)

    const origin = new URL(request.url).origin
    const { data: accessData, error: accessError } = await adminClient.auth.admin.generateLink({
      type: 'magiclink',
      email,
      options: { redirectTo: `${origin}/auth/callback?next=/mi-perfil` },
    })

    if (accessError) return internalError(accessError)

    return NextResponse.json({
      success: true,
      id: authData.user.id,
      name,
      email,
      access_link: accessData.properties?.action_link ?? null,
      onboarding_link: accessData.properties?.action_link ?? null,
    })
  } catch (err) {
    return internalError(err)
  }
}
