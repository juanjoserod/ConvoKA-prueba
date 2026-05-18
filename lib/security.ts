/**
 * Shared security utilities for API route handlers.
 * Centralises auth checks, input validation and safe error responses.
 */
import { NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'

// ─── Regex helpers ────────────────────────────────────────────────────────────

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** YYYY-MM */
export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/

/** YYYY-MM-DD */
export const ISO_DATE_RE =
  /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

// ─── Domain enums ─────────────────────────────────────────────────────────────

export const PAYMENT_TYPES = ['cuota_mensual', 'cuota_copa', 'fichaje', 'partido', 'multa', 'otro'] as const
export const MATCH_RESULTS  = ['ganado', 'perdido', 'empate', 'pendiente'] as const
export const HOME_AWAY      = ['local', 'visitante'] as const
export const POSITIONS      = ['Arquero', 'Defensa', 'Mediocampista', 'Delantero'] as const
export const JERSEY_SIZES   = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const
export const DOMINANT_FEET  = ['derecho', 'izquierdo', 'ambidiestro', 'ambos'] as const

// ─── Type guards ──────────────────────────────────────────────────────────────

export function isUUID(val: unknown): val is string {
  return typeof val === 'string' && UUID_RE.test(val)
}

export function isMonth(val: unknown): val is string {
  return typeof val === 'string' && MONTH_RE.test(val)
}

export function isISODate(val: unknown): val is string {
  return typeof val === 'string' && ISO_DATE_RE.test(val)
}

export function isInEnum<T extends string>(
  val: unknown,
  allowed: readonly T[],
): val is T {
  return typeof val === 'string' && (allowed as readonly string[]).includes(val)
}

// ─── Input sanitisation ───────────────────────────────────────────────────────

/** Trim and slice a string; returns null if empty after trim. */
export function sanitizeStr(val: unknown, maxLen: number): string | null {
  if (typeof val !== 'string') return null
  const trimmed = val.trim().slice(0, maxLen)
  return trimmed || null
}

/** Coerce to a safe positive integer within [min, max]. Returns null on failure. */
export function sanitizeInt(
  val: unknown,
  min: number,
  max: number,
): number | null {
  const n = typeof val === 'number' ? Math.trunc(val) : parseInt(String(val), 10)
  if (isNaN(n) || n < min || n > max) return null
  return n
}

/** Coerce to a safe positive number within [min, max]. Returns null on failure. */
export function sanitizeNumber(
  val: unknown,
  min: number,
  max: number,
): number | null {
  const n = typeof val === 'number' ? val : parseFloat(String(val))
  if (isNaN(n) || n < min || n > max) return null
  return n
}

// ─── Auth helpers ─────────────────────────────────────────────────────────────

type AdminResult =
  | { userId: string; errorResponse: null }
  | { userId: null;   errorResponse: NextResponse }

/**
 * Verifies the request carries a valid Supabase session from an admin user.
 * Returns `{ userId, errorResponse: null }` on success, or
 * `{ userId: null, errorResponse }` that you should return immediately.
 */
export async function requireAdmin(): Promise<AdminResult> {
  try {
    const supabase = await createServerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return {
        userId: null,
        errorResponse: NextResponse.json(
          { error: 'No autenticado' },
          { status: 401 },
        ),
      }
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profile?.role !== 'admin') {
      return {
        userId: null,
        errorResponse: NextResponse.json(
          { error: 'Sin permisos' },
          { status: 403 },
        ),
      }
    }

    return { userId: user.id, errorResponse: null }
  } catch {
    return {
      userId: null,
      errorResponse: NextResponse.json(
        { error: 'Error de autenticación' },
        { status: 500 },
      ),
    }
  }
}

// ─── Safe error response ──────────────────────────────────────────────────────

/**
 * Returns a generic 500 response.
 * Never passes raw error details to the client (A09 - Security Logging).
 */
export function internalError(
  log?: unknown,
): NextResponse {
  if (log !== undefined) {
    // Log server-side only — never exposed to the client
    console.error('[internal error]', log)
  }
  return NextResponse.json(
    { error: 'Error interno del servidor' },
    { status: 500 },
  )
}
