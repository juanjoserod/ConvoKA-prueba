'use client'

import { useState, useEffect } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { MapPin, Clock, Pencil } from 'lucide-react'
import Link from 'next/link'
import { getTeamLogo } from '@/lib/team-logos'

const HL = "Space Grotesk, sans-serif"

const TOURNAMENT_FILTERS = ['Todos', 'Copa de Verano', 'Apertura', 'Intermedio', 'Clausura'] as const

type MatchStat = {
  goals: number
  assists: number
  player: { name: string } | null
}

const CLUB_LOGO = '/club-logo.png'

type Match = {
  id: string
  date: string
  result: string
  opponent: string
  home_away: string
  goals_for: number | null
  goals_against: number | null
  venue: string | null
  time: string | null
  tournament: string | null
  opponent_logo: string | null
  stats: MatchStat[]
}

type LigaProTeam = {
  pos:         number
  team:        string
  pts:         number
  pj:          number
  pg:          number
  pe:          number
  pp:          number
  gf:          number
  gc:          number
  dif:         number
  isElTomillo: boolean
}

type StandingsResponse = {
  tournamentId: number
  groups: Array<{ name: string; teams: LigaProTeam[] }>
  clubGroup: { name: string; teams: LigaProTeam[] } | null
}

function MatchCard({ match, showStats }: { match: Match; showStats?: boolean }) {
  const isPending = match.result === 'pendiente'
  const scorers = match.stats.filter(s => s.goals > 0)
  const assisters = match.stats.filter(s => s.assists > 0)

  const resultConfig: Record<string, { bg: string; text: string; label: string }> = {
    ganado: { bg: 'bg-[#87faaa]', text: 'text-[#00210d]', label: 'Victoria' },
    perdido: { bg: 'bg-[#ffdad6]', text: 'text-[#93000a]', label: 'Derrota' },
    empate: { bg: 'bg-[#e5e2e1]', text: 'text-[#474646]', label: 'Empate' },
    pendiente: { bg: 'bg-[#eeeeee]', text: 'text-[#5f5e5e]', label: 'Próximo' },
  }
  const rc = resultConfig[match.result] ?? resultConfig.pendiente

  return (
    <Link href={`/partidos/${match.id}`} className="block bg-white rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          {/* Badge + date */}
          <div className="flex items-center gap-2 mb-3">
            <span className={`text-[10px] px-2.5 py-1 rounded-full font-black uppercase tracking-wider ${rc.bg} ${rc.text}`}
                  style={{ fontFamily: HL }}>
              {rc.label}
            </span>
            <span className="text-[10px] text-[#5f5e5e] uppercase tracking-wider font-bold" style={{ fontFamily: HL }}>
              {format(parseLocalDate(match.date), "EEEE d 'de' MMMM", { locale: es })}
            </span>
            {match.tournament && (
              <span className="text-[10px] text-[#006a37] uppercase tracking-wider font-bold" style={{ fontFamily: HL }}>
                · {match.tournament}
              </span>
            )}
          </div>

          {/* Teams + score */}
          <div className="flex items-center gap-4">
            <div className="text-center min-w-[80px]">
              <div className="w-10 h-10 mx-auto mb-1 rounded-full bg-[#f3f3f3] flex items-center justify-center overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={CLUB_LOGO} alt="Mi Club" className="w-full h-full object-contain p-0.5" onError={e => { (e.target as HTMLImageElement).style.display='none' }} />
              </div>
              <p className="font-black text-sm text-[#1a1c1c]" style={{ fontFamily: HL }}>Mi Club</p>
              <p className="text-[10px] text-[#5f5e5e] uppercase tracking-widest" style={{ fontFamily: HL }}>
                {match.home_away === 'local' ? 'Local' : 'Visitante'}
              </p>
            </div>

            {!isPending ? (
              <div className="flex items-center gap-2 bg-[#1a1c1c] rounded-xl px-4 py-2">
                <span className="text-2xl font-black text-white" style={{ fontFamily: HL }}>{match.goals_for}</span>
                <span className="text-[#5f5e5e] font-bold text-sm">-</span>
                <span className="text-2xl font-black text-white" style={{ fontFamily: HL }}>{match.goals_against}</span>
              </div>
            ) : (
              <div className="bg-[#f3f3f3] rounded-xl px-5 py-2">
                <span className="text-[#5f5e5e] font-black text-lg" style={{ fontFamily: HL }}>VS</span>
              </div>
            )}

            <div className="text-center min-w-[80px]">
              <div className="w-10 h-10 mx-auto mb-1 rounded-full bg-[#f3f3f3] flex items-center justify-center overflow-hidden">
                {(match.opponent_logo || getTeamLogo(match.opponent)) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={(match.opponent_logo || getTeamLogo(match.opponent))!} alt={match.opponent} className="w-full h-full object-contain p-0.5" onError={e => { (e.target as HTMLImageElement).style.display='none' }} />
                ) : (
                  <span className="text-xs font-black text-[#5f5e5e]" style={{ fontFamily: HL }}>
                    {match.opponent.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <p className="font-black text-sm text-[#1a1c1c]" style={{ fontFamily: HL }}>{match.opponent}</p>
              <p className="text-[10px] text-[#5f5e5e] uppercase tracking-widest" style={{ fontFamily: HL }}>
                {match.home_away === 'local' ? 'Visitante' : 'Local'}
              </p>
            </div>
          </div>

          {/* Meta */}
          <div className="flex items-center gap-4 mt-3 text-xs text-[#5f5e5e]">
            {match.venue ? (
              <span className="flex items-center gap-1">
                <MapPin size={11} strokeWidth={2} className="text-[#006a37]" />
                {match.venue}
              </span>
            ) : null}
            {match.time ? (
              <span className="flex items-center gap-1">
                <Clock size={11} strokeWidth={2} className="text-[#006a37]" />
                {match.time}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Scorers / Assisters */}
      {showStats && (scorers.length > 0 || assisters.length > 0) && (
        <div className="mt-4 pt-4 border-t border-[#f3f3f3] flex flex-wrap gap-4">
          {scorers.length > 0 && (
            <div>
              <p className="text-[10px] text-[#5f5e5e] uppercase tracking-widest font-bold mb-2" style={{ fontFamily: HL }}>
                Goles
              </p>
              <div className="flex flex-wrap gap-1.5">
                {scorers.map((s, i) => (
                  <span key={i} className="text-[10px] bg-[#87faaa] text-[#00210d] px-2.5 py-1 rounded-full font-black uppercase tracking-wider" style={{ fontFamily: HL }}>
                    {s.player?.name ?? 'Jugador'}{s.goals > 1 ? ` ×${s.goals}` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}
          {assisters.length > 0 && (
            <div>
              <p className="text-[10px] text-[#5f5e5e] uppercase tracking-widest font-bold mb-2" style={{ fontFamily: HL }}>
                Asistencias
              </p>
              <div className="flex flex-wrap gap-1.5">
                {assisters.map((s, i) => (
                  <span key={i} className="text-[10px] bg-[#e5e2e1] text-[#474646] px-2.5 py-1 rounded-full font-black uppercase tracking-wider" style={{ fontFamily: HL }}>
                    {s.player?.name ?? 'Jugador'}{s.assists > 1 ? ` ×${s.assists}` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Link>
  )
}

// Safe local-date parser: avoids UTC midnight → previous-day shift in UTC-3 browsers.
// Also advances Sunday dates → Monday (all Mi Club matches are on Mondays).
function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number)
  const date = new Date(y, m - 1, d) // local midnight, no UTC ambiguity
  if (date.getDay() === 0) date.setDate(date.getDate() + 1) // Sun → Mon
  return date
}

export default function PartidosClient({ matches, isAdmin = false }: { matches: Match[]; isAdmin?: boolean }) {
  const [tournamentFilter, setTournamentFilter] = useState<string>('Todos')
  const [standings, setStandings] = useState<StandingsResponse | null>(null)
  const [standingsLoading, setStandingsLoading] = useState(true)
  const [aperturaStandings, setAperturaStandings] = useState<StandingsResponse | null>(null)
  const [aperturaLoading, setAperturaLoading] = useState(true)

  useEffect(() => {
    let active = true

    async function loadStandings() {
      try {
        const [copaRes, aperturaRes] = await Promise.all([
          fetch('/api/ligapro/standings').catch(() => null),
          fetch('/api/ligapro/standings?tournamentId=504').catch(() => null),
        ])

        if (copaRes?.ok) {
          const data: StandingsResponse | null = await copaRes.json()
          if (active && data?.groups) setStandings(data)
        }
        if (active) setStandingsLoading(false)

        if (aperturaRes?.ok) {
          const data: StandingsResponse | null = await aperturaRes.json()
          if (active && data?.groups) setAperturaStandings(data)
        }
        if (active) setAperturaLoading(false)
      } catch {
        if (active) { setStandingsLoading(false); setAperturaLoading(false) }
      }
    }

    loadStandings()
    return () => { active = false }
  }, [])

  const filteredMatches = tournamentFilter === 'Todos'
    ? matches
    : matches.filter(m => m.tournament === tournamentFilter)

  // Played: most recent first (server already sends date DESC)
  const played = filteredMatches.filter(m => m.result !== 'pendiente')
  // Upcoming: soonest first
  const upcoming = filteredMatches
    .filter(m => m.result === 'pendiente')
    .sort((a, b) => a.date.localeCompare(b.date))

  const copaMatches = matches
    .filter((m) => (m.tournament ?? '').toLowerCase().includes('copa'))
    .sort((a, b) => a.date.localeCompare(b.date))
  const copaPlayed = copaMatches.filter((m) => m.result !== 'pendiente')
  const knockoutMatches = copaPlayed.slice(5)
  const shouldShowCopaStandings = tournamentFilter === 'Todos' || tournamentFilter === 'Copa de Verano'
  const shouldShowAperturaStandings = tournamentFilter === 'Todos' || tournamentFilter === 'Apertura'
  // Stats bento: use filtered played matches so numbers update per tournament filter
  const wins = played.filter(m => m.result === 'ganado').length
  const draws = played.filter(m => m.result === 'empate').length
  const losses = played.filter(m => m.result === 'perdido').length
  const goalsFor = played.reduce((a, m) => a + (m.goals_for ?? 0), 0)
  const goalsAgainst = played.reduce((a, m) => a + (m.goals_against ?? 0), 0)

  return (
    <div className="space-y-8 pb-8">

      {/* Season summary bento */}
      {played.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {[
            { label: 'Jugados', value: played.length, color: 'bg-white text-[#1a1c1c]' },
            { label: 'Ganados', value: wins, color: 'bg-[#006a37] text-white' },
            { label: 'Empates', value: draws, color: 'bg-[#e5e2e1] text-[#474646]' },
            { label: 'Perdidos', value: losses, color: 'bg-[#ffdad6] text-[#93000a]' },
            { label: 'Goles', value: `${goalsFor}:${goalsAgainst}`, color: 'bg-white text-[#1a1c1c]' },
          ].map(stat => (
            <div key={stat.label} className={`${stat.color} rounded-2xl p-5 shadow-sm text-center`}>
              <p className="text-3xl font-black leading-none mb-1" style={{ fontFamily: HL }}>{stat.value}</p>
              <p className="text-[10px] font-black uppercase tracking-widest opacity-60" style={{ fontFamily: HL }}>{stat.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tournament filter pills */}
      <div className="flex flex-wrap gap-2">
        {TOURNAMENT_FILTERS.map(t => (
          <button
            key={t}
            onClick={() => setTournamentFilter(t)}
            className={`px-5 py-2 rounded-full text-xs font-black uppercase tracking-tight transition-all ${
              tournamentFilter === t
                ? 'bg-[#006a37] text-white'
                : 'bg-[#eeeeee] text-[#5f5e5e] hover:bg-[#e2e2e2]'
            }`}
            style={{ fontFamily: HL }}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Played — most recent first */}
      <div>
        <h2 className="font-black text-xl uppercase tracking-tight text-[#1a1c1c] mb-4" style={{ fontFamily: HL }}>
          Resultados
        </h2>
        {played.length > 0 ? (
          <div className="space-y-3">
            {played.map(match => (
              <MatchCard key={match.id} match={match} showStats />
            ))}
          </div>
        ) : (
          <div className="text-center py-16 bg-white rounded-2xl shadow-sm">
            <div className="w-14 h-14 bg-[#eeeeee] rounded-full flex items-center justify-center mx-auto mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#5f5e5e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>
            </div>
            <p className="font-black text-[#1a1c1c] mb-1" style={{ fontFamily: HL }}>Sin partidos jugados aún</p>
            <p className="text-sm text-[#5f5e5e]">Los resultados se cargan desde el panel admin</p>
          </div>
        )}
      </div>

      {/* Upcoming — soonest first */}
      {upcoming.length > 0 && (
        <div>
          <h2 className="font-black text-xl uppercase tracking-tight text-[#1a1c1c] mb-4" style={{ fontFamily: HL }}>
            Próximos Partidos
          </h2>
          <div className="space-y-3">
            {upcoming.map(match => (
              <MatchCard key={match.id} match={match} />
            ))}
          </div>
        </div>
      )}

      {/* Copa de Verano standings */}
      {shouldShowCopaStandings && (
      <div>
        <div className="mb-4">
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#006a37]" style={{ fontFamily: HL }}>
            Copa de Verano
          </span>
          <h2 className="font-black text-xl uppercase tracking-tight text-[#1a1c1c] mt-0.5" style={{ fontFamily: HL }}>
            Tabla de Posiciones
          </h2>
        </div>

        {standingsLoading ? (
          <div className="bg-white rounded-2xl p-8 text-center shadow-sm">
            <p className="text-sm text-[#5f5e5e]">Cargando tabla...</p>
          </div>
        ) : standings?.clubGroup ? (
          <div className="space-y-4">
              <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
                {/* Group header */}
                <div className="px-5 py-3 bg-[#f3f3f3] flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-widest text-[#1a1c1c]" style={{ fontFamily: HL }}>
                    {standings.clubGroup.name}
                  </span>
                  <span className="text-[10px] bg-[#87faaa] text-[#00210d] px-2.5 py-0.5 rounded-full font-black uppercase tracking-widest" style={{ fontFamily: HL }}>
                    Nuestro grupo
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#eeeeee] text-[#5f5e5e]">
                        {['#','Equipo','PTS','PJ','PG','PE','PP','GF','GC','DIF'].map(h => (
                          <th key={h} className={`${h === 'Equipo' ? 'text-left px-4' : 'text-center px-3'} py-2.5 text-[10px] font-black uppercase tracking-widest`} style={{ fontFamily: HL }}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f3f3f3]">
                      {standings.clubGroup.teams.map((team) => (
                        <tr key={team.pos} className={`transition-colors ${team.isElTomillo ? 'bg-[#f0faf4]' : 'hover:bg-[#fafafa]'}`}>
                          <td className="px-4 py-2.5 text-center">
                            <span className={`text-xs font-black ${team.isElTomillo ? 'text-[#006a37]' : 'text-[#5f5e5e]'}`} style={{ fontFamily: HL }}>{team.pos}</span>
                          </td>
                          <td className="px-4 py-2.5">
                            <span className={`text-sm font-bold ${team.isElTomillo ? 'text-[#006a37]' : 'text-[#1a1c1c]'}`} style={{ fontFamily: HL }}>
                              {team.isElTomillo ? '⚽ ' : ''}{team.team}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <span className={`text-sm font-black ${team.isElTomillo ? 'text-[#006a37]' : 'text-[#1a1c1c]'}`} style={{ fontFamily: HL }}>{team.pts}</span>
                          </td>
                          <td className="px-3 py-2.5 text-center text-xs text-[#5f5e5e]">{team.pj}</td>
                          <td className="px-3 py-2.5 text-center text-xs text-[#5f5e5e]">{team.pg}</td>
                          <td className="px-3 py-2.5 text-center text-xs text-[#5f5e5e]">{team.pe}</td>
                          <td className="px-3 py-2.5 text-center text-xs text-[#5f5e5e]">{team.pp}</td>
                          <td className="px-3 py-2.5 text-center text-xs text-[#5f5e5e]">{team.gf}</td>
                          <td className="px-3 py-2.5 text-center text-xs text-[#5f5e5e]">{team.gc}</td>
                          <td className="px-3 py-2.5 text-center text-xs font-bold" style={{ fontFamily: HL }}>
                            <span className={team.dif > 0 ? 'text-[#006a37]' : team.dif < 0 ? 'text-[#ba1a1a]' : 'text-[#5f5e5e]'}>
                              {team.dif > 0 ? `+${team.dif}` : team.dif}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
              <div className="px-5 py-3 bg-[#f3f3f3] flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-widest text-[#1a1c1c]" style={{ fontFamily: HL }}>
                  Eliminatorias
                </span>
                <span className="text-[10px] text-[#5f5e5e] font-black uppercase tracking-widest" style={{ fontFamily: HL }}>
                  Copa de Verano
                </span>
              </div>

              {knockoutMatches.length > 0 ? (
                <div className="divide-y divide-[#f3f3f3]">
                  {knockoutMatches.map((match, index) => {
                    const stageLabel = index === 0 ? '4tos de final' : index === 1 ? 'Semifinal' : `Eliminatoria ${index + 1}`
                    return (
                      <div key={match.id} className="px-5 py-4 flex items-center justify-between gap-4">
                        <div>
                          <p className="text-xs text-[#5f5e5e] font-black uppercase tracking-widest mb-1" style={{ fontFamily: HL }}>
                            {stageLabel}
                          </p>
                          <p className="text-sm font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
                            Mi Club {match.goals_for ?? 0} - {match.goals_against ?? 0} {match.opponent}
                          </p>
                          <p className="text-xs text-[#5f5e5e]">
                            {format(parseLocalDate(match.date), "d 'de' MMMM", { locale: es })}
                          </p>
                        </div>
                        {isAdmin && (
                          <Link
                            href={`/admin/partidos/${match.id}/editar`}
                            className="inline-flex items-center gap-1.5 bg-[#1a1c1c] hover:bg-[#2d2f2f] text-white text-[10px] font-black uppercase tracking-wider px-3 py-2 rounded-xl transition-colors"
                            style={{ fontFamily: HL }}
                          >
                            <Pencil size={12} />
                            Editar
                          </Link>
                        )}
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="px-5 py-6 text-sm text-[#5f5e5e]">
                  Cuando cargues 4tos y semifinales de la Copa de Verano, aparecerán acá.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-8 text-center shadow-sm">
            <p className="text-sm text-[#5f5e5e]">No hay datos de tabla disponibles</p>
          </div>
        )}
      </div>
      )}

      {/* Apertura standings */}
      {shouldShowAperturaStandings && (
        <div>
          <div className="mb-4">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#006a37]" style={{ fontFamily: HL }}>
              Apertura 2026
            </span>
            <h2 className="font-black text-xl uppercase tracking-tight text-[#1a1c1c] mt-0.5" style={{ fontFamily: HL }}>
              Tabla de Posiciones
            </h2>
          </div>

          {aperturaLoading ? (
            <div className="bg-white rounded-2xl p-8 text-center shadow-sm">
              <p className="text-sm text-[#5f5e5e]">Cargando tabla...</p>
            </div>
          ) : aperturaStandings?.groups?.length ? (
            // Show Mi Club's group first (highlighted), then any other groups
            <div className="space-y-4">
              {(aperturaStandings.clubGroup
                ? [aperturaStandings.clubGroup, ...aperturaStandings.groups.filter(g => g.name !== aperturaStandings.clubGroup!.name)]
                : aperturaStandings.groups
              ).map((group) => {
                const isTomilloGroup = group.name === aperturaStandings.clubGroup?.name
                return (
                  <div key={group.name} className="bg-white rounded-2xl shadow-sm overflow-hidden">
                    <div className="px-5 py-3 bg-[#f3f3f3] flex items-center justify-between">
                      <span className="text-xs font-black uppercase tracking-widest text-[#1a1c1c]" style={{ fontFamily: HL }}>
                        {group.name}
                      </span>
                      {isTomilloGroup && (
                        <span className="text-[10px] bg-[#87faaa] text-[#00210d] px-2.5 py-0.5 rounded-full font-black uppercase tracking-widest" style={{ fontFamily: HL }}>
                          Nuestro grupo
                        </span>
                      )}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-[#eeeeee] text-[#5f5e5e]">
                            {['#','Equipo','PTS','PJ','PG','PE','PP','GF','GC','DIF'].map(h => (
                              <th key={h} className={`${h === 'Equipo' ? 'text-left px-4' : 'text-center px-3'} py-2.5 text-[10px] font-black uppercase tracking-widest`} style={{ fontFamily: HL }}>
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#f3f3f3]">
                          {group.teams.map((team) => (
                            <tr key={team.pos} className={`transition-colors ${team.isElTomillo ? 'bg-[#f0faf4]' : 'hover:bg-[#fafafa]'}`}>
                              <td className="px-4 py-2.5 text-center">
                                <span className={`text-xs font-black ${team.isElTomillo ? 'text-[#006a37]' : 'text-[#5f5e5e]'}`} style={{ fontFamily: HL }}>{team.pos}</span>
                              </td>
                              <td className="px-4 py-2.5">
                                <span className={`text-sm font-bold ${team.isElTomillo ? 'text-[#006a37]' : 'text-[#1a1c1c]'}`} style={{ fontFamily: HL }}>
                                  {team.isElTomillo ? '⚽ ' : ''}{team.team}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-center">
                                <span className={`text-sm font-black ${team.isElTomillo ? 'text-[#006a37]' : 'text-[#1a1c1c]'}`} style={{ fontFamily: HL }}>{team.pts}</span>
                              </td>
                              <td className="px-3 py-2.5 text-center text-xs text-[#5f5e5e]">{team.pj}</td>
                              <td className="px-3 py-2.5 text-center text-xs text-[#5f5e5e]">{team.pg}</td>
                              <td className="px-3 py-2.5 text-center text-xs text-[#5f5e5e]">{team.pe}</td>
                              <td className="px-3 py-2.5 text-center text-xs text-[#5f5e5e]">{team.pp}</td>
                              <td className="px-3 py-2.5 text-center text-xs text-[#5f5e5e]">{team.gf}</td>
                              <td className="px-3 py-2.5 text-center text-xs text-[#5f5e5e]">{team.gc}</td>
                              <td className="px-3 py-2.5 text-center text-xs font-bold" style={{ fontFamily: HL }}>
                                <span className={team.dif > 0 ? 'text-[#006a37]' : team.dif < 0 ? 'text-[#ba1a1a]' : 'text-[#5f5e5e]'}>
                                  {team.dif > 0 ? `+${team.dif}` : team.dif}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-8 text-center shadow-sm">
              <p className="text-sm text-[#5f5e5e]">No hay datos de tabla disponibles</p>
            </div>
          )}
        </div>
      )}

    </div>
  )
}
