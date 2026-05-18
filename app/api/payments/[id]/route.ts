import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import {
  requireAdmin,
  internalError,
  isUUID,
} from '@/lib/security'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

// PATCH /api/payments/[id] — toggle or update paid status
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

    if (typeof b.paid !== 'boolean') {
      return NextResponse.json({ error: 'El campo "paid" debe ser un booleano' }, { status: 400 })
    }

    const updateData: Record<string, unknown> = {
      paid: b.paid,
      // Set or clear paid_date depending on status
      paid_date: b.paid ? new Date().toISOString().slice(0, 10) : null,
    }

    const admin = createAdminClient()
    const { data, error } = await admin
      .from('payments')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()

    if (error) return internalError(error)
    return NextResponse.json(data)
  } catch (err) {
    return internalError(err)
  }
}
