import { createClient } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { requireAdmin, internalError, sanitizeStr } from '@/lib/security'

const ALLOWED_BADGES = ['Club', 'Torneo', 'Plantel', 'Pagos', 'Galería', 'Aviso'] as const

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

export async function POST(request: Request) {
  try {
    const { userId, errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Cuerpo de solicitud inválido' }, { status: 400 })
    }

    const b = body as Record<string, unknown>

    // ── Input validation ──────────────────────────────────────────────────────
    const title = sanitizeStr(b.title, 200)
    if (!title) {
      return NextResponse.json({ error: 'Título requerido (máx. 200 caracteres)' }, { status: 400 })
    }

    const content   = sanitizeStr(b.content, 10_000)
    const badge     = typeof b.badge === 'string' &&
      (ALLOWED_BADGES as readonly string[]).includes(b.badge)
        ? b.badge
        : 'Club'

    // image_url: must be a valid absolute URL or null
    let image_url: string | null = null
    if (typeof b.image_url === 'string' && b.image_url.trim()) {
      try {
        const parsed = new URL(b.image_url.trim())
        if (parsed.protocol === 'https:') image_url = parsed.href
      } catch {
        // invalid URL — ignore silently
      }
    }

    // ── Persist ───────────────────────────────────────────────────────────────
    const admin = createAdminClient()
    const { data, error } = await admin
      .from('news')
      .insert({ title, content, badge, image_url, created_by: userId })
      .select()
      .single()

    if (error) return internalError(error)
    return NextResponse.json(data)
  } catch (err) {
    return internalError(err)
  }
}

/** Public endpoint — news is intentionally readable without auth */
export async function GET() {
  try {
    const supabase = await createServerClient()
    const { data, error } = await supabase
      .from('news')
      .select('*, created_by:profiles(name)')
      .order('published_at', { ascending: false })

    if (error) return internalError(error)
    return NextResponse.json(data)
  } catch (err) {
    return internalError(err)
  }
}
