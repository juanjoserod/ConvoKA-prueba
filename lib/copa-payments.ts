export const CUOTA_FIJA = 400
export const PRECIO_POR_PARTIDO = 185
export const COSTO_PARTIDO_TOTAL = 3500
export const EXCLUDED_MONTHS = ['2026-02']

const CUOTA_EXENTA_NICKNAMES = ['gordo', 'el gordo', 'indio', 'bruno']
const COPA_KEYWORDS = ['copa', 'verano', 'cuota copa']

// ─── Apertura ─────────────────────────────────────────────────────────────────

// Jornadas 1-5 of Apertura 2026. Half 2 (J6-10) handled separately.
export const APERTURA_CUOTA_FIJA = 400
export const APERTURA_PRECIO_POR_PARTIDO = 185
// Players exempt from the fixed portion for Apertura (both halves)
// Only: Mateo Giosa (teo), Facundo Gambeta (gordo) and Bruno Edelsztejn
const APERTURA_EXENTO_NAMES = ['mateo giosa', 'facundo gambeta', 'bruno edelsztejn']
const APERTURA_EXENTO_NICKNAMES = ['teo', 'gordo', 'el gordo', 'bruno']

export function isExentoApertura(name: string | null, nickname: string | null): boolean {
  const n = name?.toLowerCase().trim() ?? ''
  const nick = nickname?.toLowerCase().trim() ?? ''
  // Check by full name first, then by nickname (using dedicated Apertura list, NOT Copa list)
  if (n && APERTURA_EXENTO_NAMES.includes(n)) return true
  if (nick && APERTURA_EXENTO_NICKNAMES.includes(nick)) return true
  return false
}

export function calculateCuotaApertura(
  name: string | null,
  nickname: string | null,
  matchesPlayed: number,
): number {
  const fixed = isExentoApertura(name, nickname) ? 0 : APERTURA_CUOTA_FIJA
  return fixed + matchesPlayed * APERTURA_PRECIO_POR_PARTIDO
}

export type BasicPaymentRow = {
  id: string
  player_id: string
  month: string
  amount: number
  paid: boolean
  paid_date?: string | null
  notes?: string | null
  payment_type?: string | null
  rival?: string | null
}

export function normaliseMonth(month: string): string {
  return month.slice(0, 7)
}

export function isExcludedMonth(month: string): boolean {
  return EXCLUDED_MONTHS.includes(normaliseMonth(month))
}

export function isExentoCuota(nickname: string | null): boolean {
  if (!nickname) return false
  return CUOTA_EXENTA_NICKNAMES.includes(nickname.toLowerCase().trim())
}

export function calculateCuotaCopa(nickname: string | null, matchesPlayed: number): number {
  const fixedPortion = isExentoCuota(nickname) ? 0 : CUOTA_FIJA
  return fixedPortion + matchesPlayed * PRECIO_POR_PARTIDO
}

export function isCopaPayment(payment: Pick<BasicPaymentRow, 'payment_type' | 'notes'>): boolean {
  const type = payment.payment_type?.toLowerCase() ?? ''
  const notes = payment.notes?.toLowerCase() ?? ''

  if (type === 'cuota_copa') return true

  return COPA_KEYWORDS.some((keyword) => notes.includes(keyword))
}

export function getLatestCopaPayment(payments: BasicPaymentRow[]): BasicPaymentRow | null {
  return (
    [...payments]
      .filter((payment) => isCopaPayment(payment) && !isExcludedMonth(payment.month))
      .sort((a, b) => b.month.localeCompare(a.month))[0] ?? null
  )
}
