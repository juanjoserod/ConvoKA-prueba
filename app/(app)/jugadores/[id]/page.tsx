import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { User, Target, Zap, Square, OctagonX, Pencil } from 'lucide-react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import Link from 'next/link'
import PlayerPhotos from './PlayerPhotos'
import DeletePlayerButton from '@/components/DeletePlayerButton'
import {
  CUOTA_FIJA,
  PRECIO_POR_PARTIDO,
  APERTURA_CUOTA_FIJA,
  APERTURA_PRECIO_POR_PARTIDO,
  calculateCuotaCopa,
  calculateCuotaApertura,
  getLatestCopaPayment,
  isExentoCuota,
  isExentoApertura,
} from '@/lib/copa-payments'

const positionColor: Record<string, string> = {
  Arquero: 'bg-yellow-900/40 text-yellow-400 border-yellow-800',
  Defensa: 'bg-blue-900/40 text-blue-400 border-blue-800',
  Mediocampista: 'bg-purple-900/40 text-purple-400 border-purple-800',
  Delantero: 'bg-red-900/40 text-red-400 border-red-800',
}

export default async function JugadorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  const { data: currentProfile } = await supabase.from('profiles').select('role').eq('id', user!.id).single()
  const isAdmin = currentProfile?.role === 'admin'

  const [{ data: player }, { data: stats }, { data: payments }, { data: photoPlayers }, { data: copaMatchesRaw }, { data: copaStatsRaw }, { data: aperturaMatches1Raw }, { data: aperturaMatches2Raw }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', id).single(),
    supabase
      .from('match_stats')
      .select('*, match:matches(date, opponent, result, goals_for, goals_against, home_away)')
      .eq('player_id', id)
      .order('match(date)', { ascending: false }),
    supabase
      .from('payments')
      .select('*')
      .eq('player_id', id)
      .order('month', { ascending: false }),
    supabase
      .from('photo_players')
      .select('photo:photos(id, url, caption, match_id, uploaded_at, match:matches(date, opponent))')
      .eq('player_id', id)
      .order('created_at', { ascending: false })
      .limit(20),
    // Copa matches played (for cuota calculation)
    supabase
      .from('matches')
      .select('id')
      .or('tournament.ilike.%Copa%,tournament.eq.Copa de Verano')
      .neq('result', 'pendiente'),
    // This player's copa/apertura stats
    supabase
      .from('match_stats')
      .select('played, match:matches(id, tournament, result)')
      .eq('player_id', id)
      .eq('played', true),

    // Apertura first half: jornadas 1-5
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

  if (!player) notFound()

  // Copa de Verano payment breakdown
  const copaMatchIds = new Set((copaMatchesRaw ?? []).map(m => m.id as string))
  type StatRow = { played: boolean; match: { id: string; tournament: string | null; result: string | null } | null }
  const allPlayedStats = copaStatsRaw as StatRow[] | null
  const copaMatchesPlayed = allPlayedStats?.filter(s => s.match && copaMatchIds.has(s.match.id)).length ?? 0
  const exento = isExentoCuota(player.nickname ?? null)
  const cuotaCopa = calculateCuotaCopa(player.nickname ?? null, copaMatchesPlayed)
  const copaPayment = getLatestCopaPayment(payments ?? [])
  const fixedPortion = exento ? 0 : CUOTA_FIJA
  const variablePortion = copaMatchesPlayed * PRECIO_POR_PARTIDO

  // Apertura payment breakdown
  const aperturaIds1 = new Set((aperturaMatches1Raw ?? []).map(m => m.id as string))
  const aperturaIds2 = new Set((aperturaMatches2Raw ?? []).map(m => m.id as string))
  const aperturaPlayed1 = allPlayedStats?.filter(s => s.match && aperturaIds1.has(s.match.id)).length ?? 0
  const aperturaPlayed2 = allPlayedStats?.filter(s => s.match && aperturaIds2.has(s.match.id)).length ?? 0
  const aperturaExento = isExentoApertura(player.name, player.nickname ?? null)
  const aperturaCuota1 = calculateCuotaApertura(player.name, player.nickname ?? null, aperturaPlayed1)
  const aperturaCuota2 = calculateCuotaApertura(player.name, player.nickname ?? null, aperturaPlayed2)
  const aperturaPayment1 = (payments ?? []).find(p => p.payment_type === 'cuota_apertura_1') ?? null
  const aperturaPayment2 = (payments ?? []).find(p => p.payment_type === 'cuota_apertura_2') ?? null

  const totalGoals = stats?.reduce((a, s) => a + s.goals, 0) ?? 0
  const totalAssists = stats?.reduce((a, s) => a + s.assists, 0) ?? 0
  const totalYellow = stats?.reduce((a, s) => a + s.yellow_cards, 0) ?? 0
  const totalRed = stats?.reduce((a, s) => a + s.red_cards, 0) ?? 0
  const totalPlayed = stats?.filter(s => s.played).length ?? 0

  // Flatten photo_players join result into a clean photo array
  type DetectedPhoto = {
    id: string
    url: string
    caption: string | null
    match: { date: string; opponent: string } | null
  }
  const detectedPhotos: DetectedPhoto[] = (photoPlayers ?? [])
    .map(row => {
      const p = row.photo as unknown as Record<string, unknown> | null
      if (!p) return null
      return {
        id: p.id as string,
        url: p.url as string,
        caption: (p.caption as string | null) ?? null,
        match: (p.match as { date: string; opponent: string } | null) ?? null,
      }
    })
    .filter((p): p is DetectedPhoto => p !== null)

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Profile header */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
        <div className="flex items-start gap-5">
          <div className="w-20 h-20 bg-gray-800 rounded-full flex items-center justify-center overflow-hidden shrink-0">
            {player.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={player.photo_url} alt={player.name} className="w-full h-full object-cover" />
            ) : (
              <User size={32} className="text-gray-600" />
            )}
          </div>
          <div className="flex-1">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h1 className="text-2xl font-bold text-white">{player.name}</h1>
                {player.nickname && (
                  <p className="text-gray-400 text-sm">&quot;{player.nickname}&quot;</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {player.dorsal && (
                  <span className="text-4xl font-black text-gray-700">#{player.dorsal}</span>
                )}
                {isAdmin && (
                  <div className="flex items-start gap-2">
                    <Link href={`/admin/jugadores/${id}/editar`}
                      className="flex items-center gap-1.5 text-xs bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white px-3 py-1.5 rounded-lg transition-colors border border-gray-700">
                      <Pencil size={12} /> Editar
                    </Link>
                    <DeletePlayerButton playerId={id} />
                  </div>
                )}
              </div>
            </div>
            {player.position && (
              <span className={`inline-block mt-3 text-xs px-3 py-1 rounded-full border ${positionColor[player.position] ?? 'bg-gray-800 text-gray-400 border-gray-700'}`}>
                {player.position}
              </span>
            )}
          </div>
        </div>

        {/* Stats row */}
        <div className="grid grid-cols-5 gap-3 mt-6 pt-6 border-t border-gray-800">
          <StatItem icon={<Target size={16} className="text-green-400" />} value={totalGoals} label="Goles" />
          <StatItem icon={<Zap size={16} className="text-blue-400" />} value={totalAssists} label="Asist." />
          <StatItem icon={<User size={16} className="text-gray-400" />} value={totalPlayed} label="PJ" />
          <StatItem icon={<Square size={16} className="text-yellow-400" />} value={totalYellow} label="TA" />
          <StatItem icon={<OctagonX size={16} className="text-red-400" />} value={totalRed} label="TR" />
        </div>
      </div>

      {/* Match history */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
        <h2 className="font-semibold text-white mb-4">Historial de partidos</h2>
        <div className="space-y-2">
          {stats && stats.length > 0 ? (
            stats.map(s => {
              const match = s.match as { date: string; opponent: string; result: string; goals_for: number; goals_against: number; home_away: string } | null
              if (!match) return null
              const resultColors: Record<string, string> = {
                ganado: 'text-green-400 bg-green-900/30',
                perdido: 'text-red-400 bg-red-900/30',
                empate: 'text-yellow-400 bg-yellow-900/30',
                pendiente: 'text-gray-400 bg-gray-800',
              }
              const resultLabel: Record<string, string> = { ganado: 'G', perdido: 'P', empate: 'E', pendiente: '-' }

              return (
                <div key={s.id} className="flex items-center justify-between py-2.5 border-b border-gray-800 last:border-0">
                  <div className="flex items-center gap-3">
                    <span className={`text-xs font-bold w-6 h-6 flex items-center justify-center rounded ${resultColors[match.result]}`}>
                      {resultLabel[match.result]}
                    </span>
                    <div>
                      <p className="text-sm text-white">vs {match.opponent}</p>
                      <p className="text-xs text-gray-500">
                        {format(new Date(match.date), "d MMM yyyy", { locale: es })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    {s.goals > 0 && <span className="text-green-400">⚽ {s.goals}</span>}
                    {s.assists > 0 && <span className="text-blue-400">🎯 {s.assists}</span>}
                    {s.yellow_cards > 0 && <span className="text-yellow-400">🟨 {s.yellow_cards}</span>}
                    {s.red_cards > 0 && <span className="text-red-400">🟥 {s.red_cards}</span>}
                    {s.goals === 0 && s.assists === 0 && s.yellow_cards === 0 && s.red_cards === 0 && (
                      <span className="text-gray-600 text-xs">Jugó</span>
                    )}
                  </div>
                </div>
              )
            })
          ) : (
            <p className="text-gray-500 text-sm text-center py-4">Sin partidos registrados</p>
          )}
        </div>
      </div>

      {/* Copa de Verano cuota breakdown */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-4">
        <h2 className="font-semibold text-white">Cuota Copa de Verano</h2>

        <div className="grid grid-cols-3 gap-3">
          <div className="bg-gray-800 rounded-xl px-3 py-3 text-center">
            <p className="text-[10px] text-gray-500 uppercase tracking-widest font-bold mb-1">Fija</p>
            <p className="text-lg font-black text-white">${fixedPortion.toLocaleString()}</p>
          </div>
          <div className="bg-gray-800 rounded-xl px-3 py-3 text-center">
            <p className="text-[10px] text-gray-500 uppercase tracking-widest font-bold mb-1">Variable</p>
            <p className="text-lg font-black text-white">${variablePortion.toLocaleString()}</p>
          </div>
          <div className="bg-gray-800 rounded-xl px-3 py-3 text-center">
            <p className="text-[10px] text-gray-500 uppercase tracking-widest font-bold mb-1">Partidos</p>
            <p className="text-lg font-black text-white">{copaMatchesPlayed} PJ</p>
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <div>
            <p className="text-xs text-gray-500">
              {exento
                ? `Exento de cuota fija · ${copaMatchesPlayed} × $${PRECIO_POR_PARTIDO}`
                : `$${CUOTA_FIJA} + (${copaMatchesPlayed} × $${PRECIO_POR_PARTIDO})`}
            </p>
            <p className="text-xl font-black text-white mt-0.5">Total: ${cuotaCopa.toLocaleString()}</p>
          </div>
          <span className={`text-xs font-bold px-3 py-1.5 rounded-full border ${
            !copaPayment
              ? 'bg-gray-800 text-gray-400 border-gray-700'
              : copaPayment.paid
                ? 'bg-green-900/40 text-green-400 border-green-800'
                : 'bg-red-900/30 text-red-400 border-red-800'
          }`}>
            {!copaPayment ? 'Sin registro' : copaPayment.paid ? '✓ Pagada' : 'Pendiente'}
          </span>
        </div>
      </div>

      {/* Apertura cuota breakdown */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-4">
        <h2 className="font-semibold text-white">Cuota Apertura</h2>

        {/* Jornadas 1-5 */}
        <div className="border border-gray-700 rounded-xl p-4 space-y-3">
          <p className="text-xs text-gray-500 uppercase tracking-widest font-bold">Jornadas 1–5</p>
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-gray-800 rounded-xl px-3 py-3 text-center">
              <p className="text-[10px] text-gray-500 uppercase tracking-widest font-bold mb-1">Fija</p>
              <p className="text-lg font-black text-white">${(aperturaExento ? 0 : APERTURA_CUOTA_FIJA).toLocaleString()}</p>
            </div>
            <div className="bg-gray-800 rounded-xl px-3 py-3 text-center">
              <p className="text-[10px] text-gray-500 uppercase tracking-widest font-bold mb-1">Variable</p>
              <p className="text-lg font-black text-white">${(aperturaPlayed1 * APERTURA_PRECIO_POR_PARTIDO).toLocaleString()}</p>
            </div>
            <div className="bg-gray-800 rounded-xl px-3 py-3 text-center">
              <p className="text-[10px] text-gray-500 uppercase tracking-widest font-bold mb-1">Partidos</p>
              <p className="text-lg font-black text-white">{aperturaPlayed1} PJ</p>
            </div>
          </div>
          <div className="flex items-center justify-between pt-1">
            <div>
              <p className="text-xs text-gray-500">
                {aperturaExento
                  ? `Exento de fija · ${aperturaPlayed1} × $${APERTURA_PRECIO_POR_PARTIDO}`
                  : `$${APERTURA_CUOTA_FIJA} + (${aperturaPlayed1} × $${APERTURA_PRECIO_POR_PARTIDO})`}
              </p>
              <p className="text-xl font-black text-white mt-0.5">Total: ${aperturaCuota1.toLocaleString()}</p>
            </div>
            <span className={`text-xs font-bold px-3 py-1.5 rounded-full border ${
              !aperturaPayment1
                ? 'bg-gray-800 text-gray-400 border-gray-700'
                : aperturaPayment1.paid
                  ? 'bg-green-900/40 text-green-400 border-green-800'
                  : 'bg-red-900/30 text-red-400 border-red-800'
            }`}>
              {!aperturaPayment1 ? 'Sin registro' : aperturaPayment1.paid ? '✓ Pagada' : 'Pendiente'}
            </span>
          </div>
        </div>

        {/* Jornadas 6-10 */}
        <div className="border border-gray-700 rounded-xl p-4 space-y-3">
          <p className="text-xs text-gray-500 uppercase tracking-widest font-bold">Jornadas 6–10</p>
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-gray-800 rounded-xl px-3 py-3 text-center">
              <p className="text-[10px] text-gray-500 uppercase tracking-widest font-bold mb-1">Fija</p>
              <p className="text-lg font-black text-white">${(aperturaExento ? 0 : APERTURA_CUOTA_FIJA).toLocaleString()}</p>
            </div>
            <div className="bg-gray-800 rounded-xl px-3 py-3 text-center">
              <p className="text-[10px] text-gray-500 uppercase tracking-widest font-bold mb-1">Variable</p>
              <p className="text-lg font-black text-white">${(aperturaPlayed2 * APERTURA_PRECIO_POR_PARTIDO).toLocaleString()}</p>
            </div>
            <div className="bg-gray-800 rounded-xl px-3 py-3 text-center">
              <p className="text-[10px] text-gray-500 uppercase tracking-widest font-bold mb-1">Partidos</p>
              <p className="text-lg font-black text-white">{aperturaPlayed2} PJ</p>
            </div>
          </div>
          <div className="flex items-center justify-between pt-1">
            <div>
              <p className="text-xs text-gray-500">
                {aperturaExento
                  ? `Exento de fija · ${aperturaPlayed2} × $${APERTURA_PRECIO_POR_PARTIDO}`
                  : `$${APERTURA_CUOTA_FIJA} + (${aperturaPlayed2} × $${APERTURA_PRECIO_POR_PARTIDO})`}
              </p>
              <p className="text-xl font-black text-white mt-0.5">Total: ${aperturaCuota2.toLocaleString()}</p>
            </div>
            <span className={`text-xs font-bold px-3 py-1.5 rounded-full border ${
              !aperturaPayment2
                ? 'bg-gray-800 text-gray-400 border-gray-700'
                : aperturaPayment2.paid
                  ? 'bg-green-900/40 text-green-400 border-green-800'
                  : 'bg-red-900/30 text-red-400 border-red-800'
            }`}>
              {!aperturaPayment2 ? 'Sin registro' : aperturaPayment2.paid ? '✓ Pagada' : 'Pendiente'}
            </span>
          </div>
        </div>
      </div>

      {/* Payment history */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
        <h2 className="font-semibold text-white mb-4">Historial de pagos</h2>
        <div className="space-y-0">
          {/* Virtual fichaje row — shown when no DB record exists for fichaje */}
          {!(payments ?? []).some(p => p.payment_type === 'fichaje') && (
            <div className="flex items-center justify-between py-3 border-b border-gray-800">
              <div className="flex items-center gap-3">
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${player.fichaje_pago ? 'bg-green-900/30 text-green-400 border-green-800' : 'bg-red-900/30 text-red-400 border-red-800'}`}>
                  {player.fichaje_pago ? 'Pago' : 'Pendiente'}
                </span>
                <div>
                  <p className="text-sm text-white">Fichaje</p>
                  <p className="text-xs text-gray-500">Temporada 2025</p>
                </div>
              </div>
              <span className="text-sm text-gray-600">—</span>
            </div>
          )}

          {payments && payments.filter(p => p.payment_type !== 'otro').length > 0 ? (
            payments
              .filter(p => p.payment_type !== 'otro')
              .map(p => {
                // Map type to display label
                const isCopa = p.payment_type === 'cuota_copa' || p.payment_type === 'cuota_mensual'
                const typeLabels: Record<string, string> = {
                  cuota_mensual: 'Cuota Copa de Verano',
                  cuota_copa: 'Cuota Copa de Verano',
                  cuota_apertura_1: 'Apertura 1/2',
                  cuota_apertura_2: 'Apertura 2/2',
                  fichaje: 'Fichaje',
                  partido: 'Partido',
                  multa: 'Multa',
                }
                const typeLabel = typeLabels[p.payment_type] ?? p.payment_type ?? 'Cuota'
                // For Copa payments, show the calculated cuota amount (not the stored DB amount which may be stale)
                const displayAmount = isCopa ? cuotaCopa : p.amount
                return (
                  <div key={p.id} className="flex items-center justify-between py-3 border-b border-gray-800 last:border-0">
                    <div className="flex items-center gap-3">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${p.paid ? 'bg-green-900/30 text-green-400 border-green-800' : 'bg-red-900/30 text-red-400 border-red-800'}`}>
                        {p.paid ? 'Pago' : 'Pendiente'}
                      </span>
                      <div>
                        <p className="text-sm text-white">{typeLabel}</p>
                        <p className="text-xs text-gray-500">
                          {format(new Date(p.month.slice(0, 7) + '-01'), 'MMMM yyyy', { locale: es })}
                          {p.paid_date ? ` · pagado ${format(new Date(p.paid_date), 'd MMM', { locale: es })}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold text-white">${displayAmount.toLocaleString()}</span>
                  </div>
                )
              })
          ) : (
            <p className="text-gray-500 text-sm text-center py-4">Sin pagos registrados</p>
          )}
        </div>
      </div>

      {/* Detected photos */}
      <PlayerPhotos photos={detectedPhotos} />
    </div>
  )
}

function StatItem({ icon, value, label }: { icon: React.ReactNode; value: number; label: string }) {
  return (
    <div className="text-center">
      <div className="flex justify-center mb-1">{icon}</div>
      <p className="text-xl font-bold text-white">{value}</p>
      <p className="text-xs text-gray-500">{label}</p>
    </div>
  )
}
