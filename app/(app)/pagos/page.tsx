import { createClient } from '@/lib/supabase/server'
import PagosClient from '@/components/PagosClient'
import {
  COSTO_PARTIDO_TOTAL,
  EXCLUDED_MONTHS,
  calculateCuotaCopa,
  calculateCuotaApertura,
  getLatestCopaPayment,
  isExentoCuota,
  isExentoApertura,
  normaliseMonth,
} from '@/lib/copa-payments'

// ─── Types ────────────────────────────────────────────────────────────────────

export type PaymentRow = {
  id: string
  player_id: string
  month: string
  amount: number
  paid: boolean
  paid_date: string | null
  notes: string | null
  payment_type: string
  rival?: string | null
}

export type PlayerWithPayments = {
  id: string
  name: string
  nickname: string | null
  photo_url: string | null
  fichaje_pago: boolean
  exento: boolean   // true = exempt from $400 fixed cuota (Copa)
  aperturaExento: boolean
  // Copa de Verano
  copaMatchesPlayed: number
  cuotaCopa: number
  copaPayment: PaymentRow | null
  // Apertura — first 5 jornadas
  aperturaMatchesPlayed1: number
  aperturaCuota1: number
  aperturaPayment1: PaymentRow | null
  // Apertura — jornadas 6-10
  aperturaMatchesPlayed2: number
  aperturaCuota2: number
  aperturaPayment2: PaymentRow | null
  // Full payment history
  paymentHistory: PaymentRow[]
  // Last 5 months payment history
  monthlyPayments: Record<string, { paid: boolean; amount: number; id: string }>
}

export type PagosPageData = {
  players: PlayerWithPayments[]
  months: string[]
  totalCollected: number
  totalOwed: number
  paidPct: number
  debtorsCount: number
  copaMatchCount: number
  extraParaAsados: number
  isAdmin: boolean
}

// ─── Server Component ─────────────────────────────────────────────────────────

export default async function PagosPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  // Fetch all needed data in parallel
  const [
    { data: currentProfile },
    { data: playersRaw },
    { data: paymentsRaw },
    { data: copaMatchesRaw },
    { data: allStatsRaw },
    { data: aperturaMatches1Raw },
    { data: aperturaMatches2Raw },
  ] = await Promise.all([
    user
      ? supabase.from('profiles').select('role').eq('id', user.id).single()
      : Promise.resolve({ data: null }),
    supabase
      .from('profiles')
      .select('id, name, nickname, photo_url, fichaje_pago')
      .eq('role', 'jugador')
      .order('name'),

    supabase
      .from('payments')
      .select('id, player_id, month, amount, paid, paid_date, notes, payment_type, rival')
      .order('month', { ascending: false }),

    // Copa de Verano matches that have been played (result != 'pendiente')
    supabase
      .from('matches')
      .select('id, tournament, result')
      .or('tournament.ilike.%Copa%,tournament.eq.Copa de Verano')
      .neq('result', 'pendiente'),

    // All match stats (played=true) — reused for both Copa and Apertura counts
    supabase
      .from('match_stats')
      .select('player_id, played, match:matches(id, tournament, result)')
      .eq('played', true),

    // Apertura first half: jornadas 1-5 (first 5 played Apertura matches by date)
    supabase
      .from('matches')
      .select('id')
      .eq('tournament', 'Apertura')
      .neq('result', 'pendiente')
      .order('date', { ascending: true })
      .limit(5),

    // Apertura second half: jornadas 6-10
    supabase
      .from('matches')
      .select('id')
      .eq('tournament', 'Apertura')
      .neq('result', 'pendiente')
      .order('date', { ascending: true })
      .range(5, 9),
  ])

  const players = playersRaw ?? []
  const payments = (paymentsRaw ?? []) as PaymentRow[]
  const copaMatches = copaMatchesRaw ?? []
  const isAdmin = currentProfile?.role === 'admin'

  // Apertura match ID sets for first/second half
  const aperturaIds1 = new Set((aperturaMatches1Raw ?? []).map(m => m.id as string))
  const aperturaIds2 = new Set((aperturaMatches2Raw ?? []).map(m => m.id as string))

  // Build a set of Copa de Verano match IDs for fast lookup
  const copaMatchIds = new Set(copaMatches.map((m) => m.id as string))
  const copaMatchCount = copaMatches.length

  // Count Copa de Verano matches played per player
  type StatRow = {
    player_id: string
    played: boolean
    match: { id: string; tournament: string | null; result: string | null } | null
  }

  const copaMatchesByPlayer: Record<string, number> = {}
  const aperturaByPlayer1: Record<string, number> = {}
  const aperturaByPlayer2: Record<string, number> = {}
  ;(allStatsRaw as StatRow[] | null)?.forEach((s) => {
    if (!s.match) return
    const matchId = s.match.id
    if (copaMatchIds.has(matchId)) {
      copaMatchesByPlayer[s.player_id] = (copaMatchesByPlayer[s.player_id] ?? 0) + 1
    }
    if (aperturaIds1.has(matchId)) {
      aperturaByPlayer1[s.player_id] = (aperturaByPlayer1[s.player_id] ?? 0) + 1
    }
    if (aperturaIds2.has(matchId)) {
      aperturaByPlayer2[s.player_id] = (aperturaByPlayer2[s.player_id] ?? 0) + 1
    }
  })

  // Build payment lookup: player_id → normalised-month → payment
  // Keys are always YYYY-MM (first 7 chars) regardless of how the DB stores them.
  const paymentMatrix: Record<string, Record<string, PaymentRow>> = {}
  players.forEach((p) => { paymentMatrix[p.id] = {} })
  payments.forEach((p) => {
    if (paymentMatrix[p.player_id]) {
      const key = p.month.slice(0, 7)
      paymentMatrix[p.player_id][key] = p
    }
  })

  const copaPaymentByPlayer: Record<string, PaymentRow | null> = {}
  players.forEach((p) => {
    const playerPayments = payments.filter((pay) => pay.player_id === p.id)
    copaPaymentByPlayer[p.id] = getLatestCopaPayment(playerPayments) as PaymentRow | null
  })

  const allMonths = [...new Set(payments.map((p) => normaliseMonth(p.month)))]
    .filter(m => !EXCLUDED_MONTHS.includes(m))
    .sort()
    .reverse()
  const months = allMonths.slice(0, 5)

  // Build PlayerWithPayments rows
  const playerRows: PlayerWithPayments[] = players.map((p) => {
    const pj = copaMatchesByPlayer[p.id] ?? 0
    const exento = isExentoCuota(p.nickname ?? null)
    const cuotaCopa = calculateCuotaCopa(p.nickname ?? null, pj)

    const playerPayments = payments.filter((pay) => pay.player_id === p.id)
    const aperturaPayment1 = playerPayments.find(pay => pay.payment_type === 'cuota_apertura_1') ?? null
    const aperturaPayment2 = playerPayments.find(pay => pay.payment_type === 'cuota_apertura_2') ?? null

    const aperturaExento = isExentoApertura(p.name, p.nickname ?? null)
    const aperturaPlayed1 = aperturaByPlayer1[p.id] ?? 0
    const aperturaPlayed2 = aperturaByPlayer2[p.id] ?? 0
    const aperturaCuota1 = calculateCuotaApertura(p.name, p.nickname ?? null, aperturaPlayed1)
    const aperturaCuota2 = calculateCuotaApertura(p.name, p.nickname ?? null, aperturaPlayed2)

    return {
      id: p.id,
      name: p.name,
      nickname: p.nickname ?? null,
      photo_url: p.photo_url ?? null,
      fichaje_pago: p.fichaje_pago ?? false,
      exento,
      aperturaExento,
      copaMatchesPlayed: pj,
      cuotaCopa,
      copaPayment: copaPaymentByPlayer[p.id] ?? null,
      aperturaMatchesPlayed1: aperturaPlayed1,
      aperturaCuota1,
      aperturaPayment1,
      aperturaMatchesPlayed2: aperturaPlayed2,
      aperturaCuota2,
      aperturaPayment2,
      paymentHistory: playerPayments,
      monthlyPayments: Object.fromEntries(
        months.map((m) => {
          const pay = paymentMatrix[p.id]?.[m]
          return [m, pay ? { paid: pay.paid, amount: pay.amount, id: pay.id } : undefined]
        }).filter(([, v]) => v !== undefined) as [string, { paid: boolean; amount: number; id: string }][],
      ),
    }
  })

  const totalMatchCosts = copaMatchCount * COSTO_PARTIDO_TOTAL
  const totalCollected = playerRows.reduce((sum, player) => {
    if (player.copaPayment?.paid) return sum + player.cuotaCopa
    return sum
  }, 0)
  const totalOwed = Math.max(totalMatchCosts - totalCollected, 0)
  const debtorsCount = playerRows.filter((player) => player.cuotaCopa > 0 && !player.copaPayment?.paid).length
  const paidPct = totalMatchCosts > 0
    ? Math.min(Math.round((totalCollected / totalMatchCosts) * 100), 100)
    : 0
  const extraParaAsados = Math.max(totalCollected - totalMatchCosts, 0)

  const pageData: PagosPageData = {
    players: playerRows,
    months,
    totalCollected,
    totalOwed,
    paidPct,
    debtorsCount,
    copaMatchCount,
    extraParaAsados,
    isAdmin,
  }

  return <PagosClient data={pageData} />
}
