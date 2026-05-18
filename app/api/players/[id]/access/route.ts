import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { internalError, isUUID, requireAdmin } from '@/lib/security'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

export async function GET(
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
    const { data, error } = await adminClient.auth.admin.getUserById(id)
    if (error) return internalError(error)

    return NextResponse.json({
      email: data.user?.email ?? null,
      last_sign_in_at: data.user?.last_sign_in_at ?? null,
      created_at: data.user?.created_at ?? null,
    })
  } catch (err) {
    return internalError(err)
  }
}

export async function POST(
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

    const adminClient = createAdminClient()
    const { data: userData, error: userError } = await adminClient.auth.admin.getUserById(id)
    if (userError) return internalError(userError)

    const email = userData.user?.email?.toLowerCase()
    if (!email) {
      return NextResponse.json({ error: 'Este jugador no tiene email asociado en Auth' }, { status: 400 })
    }

    const origin = new URL(request.url).origin
    const { data, error } = await adminClient.auth.admin.generateLink({
      type: 'magiclink',
      email,
      options: { redirectTo: `${origin}/auth/callback?next=/mi-perfil` },
    })

    if (error) return internalError(error)

    return NextResponse.json({
      success: true,
      email,
      access_link: data.properties?.action_link ?? null,
      onboarding_link: data.properties?.action_link ?? null,
    })
  } catch (err) {
    return internalError(err)
  }
}
