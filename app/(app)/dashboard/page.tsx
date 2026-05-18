import { createClient } from '@/lib/supabase/server'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import Link from 'next/link'

// Matches stored with a Sunday date (LigaPro API) are shifted to Monday.
function fixDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  if (date.getDay() === 0) date.setDate(date.getDate() + 1)
  return date
}
import {
  calculateCuotaCopa,
  getLatestCopaPayment,
} from '@/lib/copa-payments'
import { getTeamLogo } from '@/lib/team-logos'

const CLUB_LOGO = '/club-logo.png'

const HL = "Space Grotesk, sans-serif"

export default async function DashboardPage() {
  const supabase = await createClient()

  const [
    { data: matches },
    { data: nextMatchData },
    { data: payments },
    { data: players },
    { data: copaMatches },
    { data: copaStats },
    { data: newsItems },
  ] = await Promise.all([
    supabase
      .from('matches')
      .select('id, date, result, opponent, home_away, goals_for, goals_against, venue, time')
      .neq('result', 'pendiente')
      .order('date', { ascending: false })
      .limit(10),
    supabase
      .from('matches')
      .select('id, date, result, opponent, home_away, venue, time')
      .eq('result', 'pendiente')
      .order('date', { ascending: true })
      .limit(1),
    supabase.from('payments').select('id, player_id, month, amount, paid, paid_date, notes, payment_type, rival'),
    supabase.from('profiles').select('id, name, nickname').eq('role', 'jugador'),
    supabase
      .from('matches')
      .select('id, tournament, result')
      .or('tournament.ilike.%Copa%,tournament.eq.Copa de Verano')
      .neq('result', 'pendiente'),
    supabase
      .from('match_stats')
      .select('player_id, played, match:matches(id, tournament, result)')
      .eq('played', true),
    supabase
      .from('news')
      .select('id, title, content, badge, image_url, published_at')
      .order('published_at', { ascending: false })
      .limit(3),
  ])

  const playedMatches = matches ?? []
  const lastMatch = playedMatches[0]
  const nextMatch = nextMatchData?.[0] ?? null
  const totalPlayers = players?.length ?? 0
  const paymentsList = payments ?? []
  const playersList = players ?? []
  const copaMatchIds = new Set((copaMatches ?? []).map((match) => match.id as string))
  const paymentsByPlayer = new Map<string, typeof paymentsList>()
  paymentsList.forEach((payment) => {
    const current = paymentsByPlayer.get(payment.player_id) ?? []
    current.push(payment)
    paymentsByPlayer.set(payment.player_id, current)
  })

  const copaMatchesByPlayer: Record<string, number> = {}
  ;(
    copaStats as
      | { player_id: string; played: boolean; match: { id: string } | null }[]
      | null
  )?.forEach((stat) => {
    if (!stat.match || !copaMatchIds.has(stat.match.id)) return
    copaMatchesByPlayer[stat.player_id] = (copaMatchesByPlayer[stat.player_id] ?? 0) + 1
  })

  const debtors = playersList
    .map((player) => {
      const cuotaCopa = calculateCuotaCopa(player.nickname ?? null, copaMatchesByPlayer[player.id] ?? 0)
      const copaPayment = getLatestCopaPayment(paymentsByPlayer.get(player.id) ?? [])

      return {
        id: player.id,
        name: player.name,
        cuotaCopa,
        copaPayment,
      }
    })
    .filter((player) => player.cuotaCopa > 0 && !player.copaPayment?.paid)

  const news = newsItems ?? []
  const wins = playedMatches.filter(m => m.result === 'ganado').length
  const draws = playedMatches.filter(m => m.result === 'empate').length
  const losses = playedMatches.filter(m => m.result === 'perdido').length
  const goalsFor = playedMatches.reduce((a, m) => a + (m.goals_for ?? 0), 0)

  const racha = playedMatches.slice(0, 5).reverse().map(m =>
    m.result === 'ganado' ? 'V' : m.result === 'empate' ? 'E' : 'P'
  )

  return (
    <div className="space-y-8 pb-8">

      {/* Page header */}
      <div>
        <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#006a37]" style={{ fontFamily: HL }}>
          Torneo Verano · Liga PRO Uruguay
        </span>
        <h1 className="text-4xl md:text-5xl font-black tracking-tighter text-[#1a1c1c] mt-1" style={{ fontFamily: HL }}>
          Dashboard
        </h1>
      </div>

      {/* Bento top grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">

        {/* Próximo Partido */}
        <div className="lg:col-span-7 bg-white rounded-2xl p-7 shadow-sm flex flex-col justify-between min-h-[280px]">
          <div className="flex justify-between items-start">
            <div>
              <span className="bg-[#87faaa] text-[#00210d] px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider inline-block" style={{ fontFamily: HL }}>
                Próximo Partido
              </span>
              <h2 className="text-2xl font-black tracking-tight mt-2 text-[#1a1c1c]" style={{ fontFamily: HL }}>
                {nextMatch ? `vs ${nextMatch.opponent}` : 'Sin próximos partidos'}
              </h2>
            </div>
            {nextMatch && (
              <div className="text-right">
                <p className="font-black text-lg text-[#1a1c1c]" style={{ fontFamily: HL }}>
                  {format(fixDate(nextMatch.date), 'd MMM', { locale: es }).toUpperCase()}
                </p>
                {nextMatch.time && (
                  <p className="text-[10px] text-[#5f5e5e] uppercase font-bold tracking-widest" style={{ fontFamily: HL }}>
                    {nextMatch.time} HS
                  </p>
                )}
              </div>
            )}
          </div>

          {nextMatch ? (
            <div className="flex items-center justify-around py-4">
              <div className="text-center">
                <div className="w-16 h-16 bg-[#eeeeee] rounded-full flex items-center justify-center mx-auto mb-2 overflow-hidden">
                  <img src={CLUB_LOGO} alt="Mi Club" className="w-full h-full object-contain p-1.5" />
                </div>
                <p className="font-black text-sm uppercase text-[#1a1c1c]" style={{ fontFamily: HL }}>Mi Club</p>
                <p className="text-[10px] text-[#5f5e5e] uppercase tracking-widest" style={{ fontFamily: HL }}>
                  {nextMatch.home_away === 'local' ? 'Local' : 'Visitante'}
                </p>
              </div>
              <div className="text-3xl font-black text-[#e2e2e2]" style={{ fontFamily: HL }}>VS</div>
              <div className="text-center">
                <div className="w-16 h-16 bg-[#eeeeee] rounded-full flex items-center justify-center mx-auto mb-2 overflow-hidden">
                  {getTeamLogo(nextMatch.opponent) ? (
                    <img src={getTeamLogo(nextMatch.opponent)!} alt={nextMatch.opponent} className="w-full h-full object-contain p-1" />
                  ) : (
                    <span className="text-lg font-black text-[#5f5e5e]" style={{ fontFamily: HL }}>
                      {nextMatch.opponent.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <p className="font-black text-sm uppercase text-[#1a1c1c]" style={{ fontFamily: HL }}>{nextMatch.opponent}</p>
                <p className="text-[10px] text-[#5f5e5e] uppercase tracking-widest" style={{ fontFamily: HL }}>
                  {nextMatch.home_away === 'local' ? 'Visitante' : 'Local'}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center py-8 text-[#5f5e5e] text-sm">
              No hay partidos programados aún
            </div>
          )}

          {nextMatch?.venue && (
            <div className="flex items-center gap-2 text-[#5f5e5e] text-sm border-t border-[#eeeeee] pt-4 mt-2">
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#006a37" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
              <span className="text-xs">{nextMatch.venue}</span>
            </div>
          )}
        </div>

        {/* Stats rápidas */}
        <div className="lg:col-span-5 grid grid-cols-1 gap-4">
          <div className="bg-[#006a37] rounded-2xl p-6 text-white">
            <p className="text-[10px] uppercase tracking-[0.2em] font-bold opacity-70 mb-1" style={{ fontFamily: HL }}>
              Rendimiento temporada
            </p>
            <div className="flex items-baseline gap-3">
              <span className="text-5xl font-black leading-none" style={{ fontFamily: HL }}>{playedMatches.length}</span>
              <span className="font-bold text-lg opacity-80" style={{ fontFamily: HL }}>PJ</span>
            </div>
            <div className="flex items-center gap-3 mt-3">
              <span className="text-xs font-bold text-[#87faaa]" style={{ fontFamily: HL }}>
                {wins}G · {draws}E · {losses}P
              </span>
              {goalsFor > 0 && (
                <span className="text-xs text-white/60">· {goalsFor} goles a favor</span>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl p-5 shadow-sm">
              <p className="text-[10px] uppercase tracking-widest font-bold text-[#5f5e5e] mb-1" style={{ fontFamily: HL }}>Jugadores</p>
              <p className="text-3xl font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>{totalPlayers}</p>
              <p className="text-xs text-[#5f5e5e] mt-1">en el plantel</p>
            </div>
            <div className="bg-white rounded-2xl p-5 shadow-sm">
              <p className="text-[10px] uppercase tracking-widest font-bold text-[#5f5e5e] mb-1" style={{ fontFamily: HL }}>Pagos pend.</p>
              <p className={`text-3xl font-black ${debtors.length > 0 ? 'text-[#ba1a1a]' : 'text-[#006a37]'}`} style={{ fontFamily: HL }}>
                {debtors.length}
              </p>
              <p className="text-xs text-[#5f5e5e] mt-1">{debtors.length === 0 ? '¡Todos al día!' : 'pendientes'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Últimos resultados + Racha */}
      {playedMatches.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 bg-white rounded-2xl shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 bg-[#f3f3f3]">
              <h2 className="font-black text-base uppercase tracking-tight text-[#1a1c1c]" style={{ fontFamily: HL }}>
                Últimos Resultados
              </h2>
              <Link href="/partidos" className="text-[#006a37] font-black text-xs uppercase tracking-widest border-b-2 border-[#006a37] hover:opacity-70 transition-opacity pb-0.5" style={{ fontFamily: HL }}>
                Ver todos
              </Link>
            </div>
            <div className="divide-y divide-[#f3f3f3]">
              {playedMatches.slice(0, 5).map(match => {
                const colors: Record<string, string> = {
                  ganado: 'bg-[#87faaa] text-[#00210d]',
                  perdido: 'bg-[#ffdad6] text-[#93000a]',
                  empate: 'bg-[#e5e2e1] text-[#474646]',
                }
                const labels: Record<string, string> = { ganado: 'V', perdido: 'P', empate: 'E' }
                return (
                  <Link key={match.id} href={`/partidos/${match.id}`} className="flex items-center justify-between px-6 py-4 hover:bg-[#f9f9f9] transition-colors">
                    <div className="flex items-center gap-3">
                      <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${colors[match.result]}`} style={{ fontFamily: HL }}>
                        {labels[match.result]}
                      </span>
                      <div>
                        <p className="font-bold text-sm text-[#1a1c1c]">vs {match.opponent}</p>
                        <p className="text-[10px] text-[#5f5e5e] uppercase tracking-wider" style={{ fontFamily: HL }}>
                          {match.home_away === 'local' ? 'Local' : 'Visitante'} · {format(fixDate(match.date), "d MMM", { locale: es })}
                        </p>
                      </div>
                    </div>
                    <span className="text-xl font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
                      {match.goals_for} - {match.goals_against}
                    </span>
                  </Link>
                )
              })}
            </div>
          </div>

          <div className="lg:col-span-4 space-y-4">
            {lastMatch && (
              <div className="bg-[#006a37] rounded-2xl p-6 text-white relative overflow-hidden">
                <div className="absolute -right-6 -top-6 w-24 h-24 bg-[#008647] rounded-full blur-2xl opacity-50" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] opacity-70 mb-4" style={{ fontFamily: HL }}>
                  Último Resultado
                </p>
                <div className="flex items-center justify-between relative z-10">
                  <div className="text-center">
                    <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center mx-auto mb-1 overflow-hidden">
                      <img src={CLUB_LOGO} alt="Mi Club" className="w-full h-full object-contain p-1" />
                    </div>
                    <p className="text-[10px] font-bold uppercase">Mi Club</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-4xl font-black" style={{ fontFamily: HL }}>{lastMatch.goals_for}</span>
                    <span className="text-lg opacity-40 font-bold">-</span>
                    <span className="text-4xl font-black" style={{ fontFamily: HL }}>{lastMatch.goals_against}</span>
                  </div>
                  <div className="text-center">
                    <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center mx-auto mb-1 overflow-hidden">
                      {getTeamLogo(lastMatch.opponent) ? (
                        <img src={getTeamLogo(lastMatch.opponent)!} alt={lastMatch.opponent} className="w-full h-full object-contain p-1" />
                      ) : (
                        <span className="font-black text-xs text-[#5f5e5e]" style={{ fontFamily: HL }}>
                          {lastMatch.opponent.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] font-bold uppercase">{lastMatch.opponent.split(' ')[0]}</p>
                  </div>
                </div>
                <p className="text-center text-[10px] opacity-60 mt-4 bg-white/10 rounded-lg py-1.5">
                  {format(fixDate(lastMatch.date), "EEEE d 'de' MMMM", { locale: es })}
                </p>
              </div>
            )}
            {racha.length > 0 && (
              <div className="bg-white rounded-2xl p-5 shadow-sm">
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#5f5e5e] mb-3" style={{ fontFamily: HL }}>
                  Racha Actual
                </p>
                <div className="flex gap-2">
                  {racha.map((r, i) => (
                    <div key={i} className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black ${
                      r === 'V' ? 'bg-[#006a37] text-white' :
                      r === 'E' ? 'bg-[#e5e2e1] text-[#474646]' :
                      'bg-[#ffdad6] text-[#93000a]'
                    }`} style={{ fontFamily: HL }}>
                      {r}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Últimas Noticias */}
      {news.length > 0 && (
        <div>
          <div className="flex justify-between items-end mb-6">
            <div>
              <span className="text-[#006a37] font-black uppercase tracking-[0.2em] text-xs" style={{ fontFamily: HL }}>
                El Club al día
              </span>
              <h2 className="text-3xl font-black tracking-tighter mt-1 text-[#1a1c1c]" style={{ fontFamily: HL }}>
                ÚLTIMAS NOTICIAS
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {news.map((n) => (
              <Link key={n.id} href={`/noticias/${n.id}`} className="block bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow group">
                {n.image_url ? (
                  <div className="aspect-video relative overflow-hidden">
                    <img src={n.image_url} alt={n.title} className="w-full h-full object-cover" />
                  </div>
                ) : (
                  <div className="aspect-video bg-gradient-to-br from-[#006a37] to-[#008647] flex items-center justify-center relative overflow-hidden">
                    <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-white/10 rounded-full" />
                    <span className="text-6xl font-black text-white/15 select-none" style={{ fontFamily: HL }}>ET</span>
                  </div>
                )}
                <div className="p-5">
                  <div className="flex items-center gap-2 mb-2">
                    {n.badge && (
                      <span className="bg-[#f3f3f3] text-[#1a1c1c] text-[10px] font-black uppercase tracking-widest px-2.5 py-1 rounded" style={{ fontFamily: HL }}>
                        {n.badge}
                      </span>
                    )}
                    <span className="text-[10px] text-[#5f5e5e] uppercase tracking-wider font-bold" style={{ fontFamily: HL }}>
                      {new Date(n.published_at).toLocaleDateString('es-UY', { day: 'numeric', month: 'short' })}
                    </span>
                  </div>
                  <h3 className="font-black text-sm leading-tight text-[#1a1c1c] mb-2" style={{ fontFamily: HL }}>
                    {n.title}
                  </h3>
                  {n.content && <p className="text-[#5f5e5e] text-xs line-clamp-2">{n.content}</p>}
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Pagos pendientes */}
      {debtors.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 bg-[#ffdad6]">
            <h2 className="font-black text-sm uppercase tracking-tight text-[#93000a]" style={{ fontFamily: HL }}>
              Pagos Pendientes
            </h2>
            <Link href="/pagos" className="text-[#ba1a1a] font-black text-xs uppercase tracking-widest border-b border-[#ba1a1a] hover:opacity-70 transition-opacity" style={{ fontFamily: HL }}>
              Ver todos
            </Link>
          </div>
          <div className="divide-y divide-[#f3f3f3]">
            {debtors.slice(0, 5).map(p => (
              <div key={p.id} className="flex items-center justify-between px-6 py-3 hover:bg-[#f9f9f9] transition-colors">
                <span className="text-sm font-semibold text-[#1a1c1c]">{p.name}</span>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-[#5f5e5e] uppercase tracking-wider font-bold" style={{ fontFamily: HL }}>
                    Cuota Copa
                  </span>
                  <span className="bg-[#ffdad6] text-[#93000a] text-xs font-black px-2 py-0.5 rounded-full uppercase" style={{ fontFamily: HL }}>
                    ${p.cuotaCopa}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  )
}
