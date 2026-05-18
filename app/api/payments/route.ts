import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import {
  requireAdmin,
  internalError,
  isUUID,
  isMonth,
  sanitizeStr,
  sanitizeNumber,
  isInEnum,
  PAYMENT_TYPES,
} from '@/lib/security'

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

export async function POST(request: Request) {
  try {
    // Auth + role check
    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Cuerpo de solicitud inválido' }, { status: 400 })
    }

    const b = body as Record<string, unknown>

    // ── Input validation ──────────────────────────────────────────────────────

    if (!isUUID(b.player_id)) {
      return NextResponse.json({ error: 'player_id inválido' }, { status: 400 })
    }

    if (!isMonth(b.month)) {
      return NextResponse.json({ error: 'month debe tener formato YYYY-MM' }, { status: 400 })
    }

    const amount = sanitizeNumber(b.amount, 0, 1_000_000)
    if (amount === null) {
      return NextResponse.json({ error: 'amount debe ser un número entre 0 y 1.000.000' }, { status: 400 })
    }

    const payment_type = isInEnum(b.payment_type, PAYMENT_TYPES)
      ? b.payment_type
      : 'cuota_mensual'

    const paid = Boolean(b.paid)

    // Optional fields — capped at safe lengths
    const rival = sanitizeStr(b.rival, 100)
    const notes = sanitizeStr(b.notes, 500)

    // ── Persist ───────────────────────────────────────────────────────────────
    const admin = createAdminClient()
    const insertData: Record<string, unknown> = {
      player_id: b.player_id,
      month: b.month,
      amount,
      paid,
      paid_date: paid ? new Date().toISOString().slice(0, 10) : null,
      notes,
      payment_type,
      ...(rival ? { rival } : {}),
    }

    if (payment_type === 'cuota_copa') {
      const { data: existingPayment } = await admin
        .from('payments')
        .select('id')
        .eq('player_id', b.player_id)
        .eq('month', b.month)
        .maybeSingle()

      if (existingPayment?.id) {
        const { data, error } = await admin
          .from('payments')
          .update(insertData)
          .eq('id', existingPayment.id)
          .select()
          .single()

        if (error) return internalError(error)
        return NextResponse.json(data)
      }
    }

    const { data, error } = await admin
      .from('payments')
      .insert(insertData)
      .select()
      .single()

    if (error) return internalError(error)
    return NextResponse.json(data)
  } catch (err) {
    return internalError(err)
  }
}
