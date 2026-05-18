'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import DeletePlayerButton from '@/components/DeletePlayerButton'

const HL = "Space Grotesk, sans-serif"

const positionLabel: Record<string, string> = {
  Arquero: 'ARQUERO',
  Defensa: 'DEFENSA',
  Mediocampista: 'VOLANTE',
  Delantero: 'DELANTERO',
}

const FILTERS = ['Todos', 'Arqueros', 'Defensas', 'Volantes', 'Delanteros'] as const
const filterToPosition: Record<string, string | null> = {
  Todos: null,
  Arqueros: 'Arquero',
  Defensas: 'Defensa',
  Volantes: 'Mediocampista',
  Delanteros: 'Delantero',
}

const TOURNAMENT_FILTERS = ['Todos', 'Copa de Verano', 'Apertura', 'Intermedio', 'Clausura'] as const

export interface PlayerRow {
  id: string
  name: string
  nickname: string | null
  position: string | null
  dorsal: number | null
  photo_url: string | null
  stats: { goals: number; assists: number; played: number }
  paid: boolean | undefined
  fichaje_pago: boolean
  statsByTournament: Record<string, { goals: number; assists: number; played: number }>
}

export default function JugadoresGrid({ players, isAdmin = false }: { players: PlayerRow[]; isAdmin?: boolean }) {
  const [filter, setFilter] = useState<string>('Todos')
  const [tournamentFilter, setTournamentFilter] = useState<string>('Todos')

  const countsByFilter = useMemo(() => {
    const counts: Record<string, number> = { Todos: players.length }
    FILTERS.forEach((filterName) => {
      if (filterName === 'Todos') return
      counts[filterName] = players.filter((player) => player.position === filterToPosition[filterName]).length
    })
    return counts
  }, [players])

  const filtered = useMemo(
    () => (filter === 'Todos'
      ? players
      : players.filter((player) => player.position === filterToPosition[filter])),
    [filter, players],
  )

  function getStats(player: PlayerRow): { goals: number; assists: number; played: number } {
    if (tournamentFilter === 'Todos') return player.stats
    return player.statsByTournament[tournamentFilter] ?? { goals: 0, assists: 0, played: 0 }
  }

  return (
    <>
      {/* Position filter pills */}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-5 py-2 rounded-full text-xs font-black uppercase tracking-tight transition-all ${
              filter === f
                ? 'bg-[#006a37] text-white'
                : 'bg-[#eeeeee] text-[#5f5e5e] hover:bg-[#e2e2e2]'
            }`}
            style={{ fontFamily: HL }}
          >
            {f}
            {f !== 'Todos' && (
              <span className="ml-1.5 opacity-60">
                ({countsByFilter[f] ?? 0})
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tournament filter pills */}
      <div className="flex flex-wrap gap-2">
        {TOURNAMENT_FILTERS.map(t => (
          <button
            key={t}
            onClick={() => setTournamentFilter(t)}
            className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-tight transition-all ${
              tournamentFilter === t
                ? 'bg-[#1a1c1c] text-white'
                : 'bg-[#f3f3f3] text-[#5f5e5e] hover:bg-[#e2e2e2]'
            }`}
            style={{ fontFamily: HL }}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Grid */}
      {filtered.length > 0 ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filtered.map(player => {
            const s = getStats(player)
            const posLabel = positionLabel[player.position ?? ''] ?? (player.position?.toUpperCase() ?? '')

            return (
              <div key={player.id} className="space-y-2">
                <Link
                  href={`/jugadores/${player.id}`}
                  className="group relative block overflow-hidden rounded-2xl bg-[#2f3131] hover:-translate-y-1 transition-all duration-300 shadow-sm hover:shadow-lg"
                >
                {/* Image area */}
                  <div className="aspect-[3/4] overflow-hidden relative">
                  {player.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={player.photo_url}
                      alt={player.name}
                      className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#3e4a3f] to-[#1a1c1c] flex items-center justify-center">
                      <span className="text-6xl font-black text-white/10 select-none" style={{ fontFamily: HL }}>
                        {(player.nickname ?? player.name).split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()}
                      </span>
                    </div>
                  )}
                  <div className="player-card-gradient absolute inset-0" />
                  {player.dorsal && (
                    <div className="absolute top-4 left-4 text-5xl font-black text-white/15 select-none leading-none" style={{ fontFamily: HL }}>
                      {player.dorsal}
                    </div>
                  )}
                  {/* Payment badge */}
                    {player.paid !== undefined && (
                    <div className={`absolute top-4 right-4 text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-widest ${
                      player.paid ? 'bg-[#87faaa] text-[#00210d]' : 'bg-[#ffdad6] text-[#93000a]'
                    }`} style={{ fontFamily: HL }}>
                      {player.paid ? 'Al día' : 'Pendiente'}
                    </div>
                  )}
                  </div>

                {/* Info overlay at bottom */}
                  <div className="absolute bottom-0 left-0 right-0 p-5 text-white">
                  {posLabel && (
                    <div className="text-[#87faaa] text-[10px] font-black uppercase tracking-widest mb-1" style={{ fontFamily: HL }}>
                      {posLabel}
                    </div>
                  )}
                  {/* Nickname prominent, name small */}
                  {player.nickname ? (
                    <>
                      <h3 className="font-black text-xl uppercase leading-tight" style={{ fontFamily: HL }}>
                        {player.nickname}
                      </h3>
                      <p className="text-white/50 text-xs mb-2 mt-0.5">{player.name}</p>
                    </>
                  ) : (
                    <h3 className="font-black text-xl uppercase leading-tight mb-3" style={{ fontFamily: HL }}>
                      {player.name}
                    </h3>
                  )}
                  {/* Three stats: PJ | Goles | Fichaje */}
                    <div className="flex gap-3 items-center">
                    <div className="flex flex-col">
                      <span className="text-[9px] text-white/50 font-bold uppercase tracking-widest" style={{ fontFamily: HL }}>PJ</span>
                      <span className="font-black text-lg leading-none" style={{ fontFamily: HL }}>{s.played}</span>
                    </div>
                    <div className="w-px h-8 bg-white/20" />
                    <div className="flex flex-col">
                      <span className="text-[9px] text-white/50 font-bold uppercase tracking-widest" style={{ fontFamily: HL }}>Goles</span>
                      <span className="font-black text-lg leading-none" style={{ fontFamily: HL }}>{s.goals}</span>
                    </div>
                    <div className="w-px h-8 bg-white/20" />
                    <div className="flex flex-col">
                      <span className="text-[9px] text-white/50 font-bold uppercase tracking-widest" style={{ fontFamily: HL }}>Fichaje</span>
                      <span className={`font-black text-sm leading-none ${player.fichaje_pago ? 'text-[#87faaa]' : 'text-[#ffdad6]'}`} style={{ fontFamily: HL }}>
                        {player.fichaje_pago ? '✓' : '✗'}
                      </span>
                    </div>
                  </div>
                  </div>
                </Link>
                {isAdmin && (
                  <div className="flex items-center justify-between gap-2 px-1">
                    <Link
                      href={`/admin/jugadores/${player.id}/editar`}
                      className="text-xs font-semibold text-[#5f5e5e] hover:text-[#1a1c1c] transition-colors"
                    >
                      Editar jugador
                    </Link>
                    <DeletePlayerButton playerId={player.id} />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      ) : (
        <div className="text-center py-16 bg-white rounded-2xl shadow-sm">
          <p className="font-black text-[#1a1c1c] mb-1" style={{ fontFamily: HL }}>
            Sin jugadores en esta posición
          </p>
          <p className="text-sm text-[#5f5e5e]">Seleccioná otra categoría</p>
        </div>
      )}
    </>
  )
}
