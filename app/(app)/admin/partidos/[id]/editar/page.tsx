'use client'

import { useEffect, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import Link from 'next/link'
import { ArrowLeft, Save, Loader2 } from 'lucide-react'

const HL = "Space Grotesk, sans-serif"

type Player = {
  id: string
  name: string
  position: string | null
  dorsal: number | null
}

type PlayerStat = {
  player_id: string
  played: boolean
  goals: number
  assists: number
  yellow_cards: number
  red_cards: number
}

type Match = {
  id: string
  date: string
  opponent: string
  home_away: string
  venue: string | null
  time: string | null
  result: string
  goals_for: number | null
  goals_against: number | null
  tournament: string | null
  notes: string | null
  drive_folder_url: string | null
}

export default function EditarPartidoPage() {
  const router = useRouter()
  const params = useParams()
  const id = params.id as string
  const supabase = createClient()

  const [match, setMatch] = useState<Match | null>(null)
  const [players, setPlayers] = useState<Player[]>([])
  const [stats, setStats] = useState<Record<string, PlayerStat>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  // Match form fields
  const [date, setDate] = useState('')
  const [opponent, setOpponent] = useState('')
  const [homeAway, setHomeAway] = useState('local')
  const [venue, setVenue] = useState('')
  const [time, setTime] = useState('')
  const [result, setResult] = useState('pendiente')
  const [goalsFor, setGoalsFor] = useState('')
  const [goalsAgainst, setGoalsAgainst] = useState('')
  const [tournament, setTournament] = useState('')
  const [notes, setNotes] = useState('')
  const [driveUrl, setDriveUrl] = useState('')

  useEffect(() => {
    async function load() {
      const [{ data: matchData }, { data: playersData }, { data: statsData }] = await Promise.all([
        supabase.from('matches').select('*').eq('id', id).single(),
        supabase.from('profiles').select('id, name, position, dorsal').eq('role', 'jugador').order('name'),
        supabase.from('match_stats').select('*').eq('match_id', id),
      ])

      if (matchData) {
        setMatch(matchData)
        setDate(matchData.date)
        setOpponent(matchData.opponent)
        setHomeAway(matchData.home_away)
        setVenue(matchData.venue ?? '')
        setTime(matchData.time ?? '')
        setResult(matchData.result)
        setGoalsFor(matchData.goals_for?.toString() ?? '')
        setGoalsAgainst(matchData.goals_against?.toString() ?? '')
        setTournament(matchData.tournament ?? '')
        setNotes(matchData.notes ?? '')
        setDriveUrl(matchData.drive_folder_url ?? '')
      }

      if (playersData) setPlayers(playersData)

      // Build stats map
      const statsMap: Record<string, PlayerStat> = {}
      playersData?.forEach(p => {
        statsMap[p.id] = { player_id: p.id, played: false, goals: 0, assists: 0, yellow_cards: 0, red_cards: 0 }
      })
      statsData?.forEach(s => {
        statsMap[s.player_id] = {
          player_id: s.player_id, played: s.played,
          goals: s.goals, assists: s.assists,
          yellow_cards: s.yellow_cards, red_cards: s.red_cards,
        }
      })
      setStats(statsMap)
      setLoading(false)
    }
    load()
  }, [id])

  function updateStat(playerId: string, field: keyof PlayerStat, value: boolean | number) {
    setStats(prev => ({
      ...prev,
      [playerId]: { ...prev[playerId], [field]: value },
    }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError('')

    try {
      // Update match
      const matchRes = await fetch(`/api/matches/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date, opponent, home_away: homeAway, venue, time, result,
          goals_for: goalsFor ? parseInt(goalsFor) : null,
          goals_against: goalsAgainst ? parseInt(goalsAgainst) : null,
          tournament, notes, drive_folder_url: driveUrl,
        }),
      })
      if (!matchRes.ok) throw new Error('Error al actualizar partido')

      // Update stats
      const statsRes = await fetch(`/api/matches/${id}/stats`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ players: Object.values(stats) }),
      })
      if (!statsRes.ok) throw new Error('Error al guardar estadísticas')

      setSuccess(true)
      setTimeout(() => router.push(`/partidos/${id}`), 1200)
    } catch (err) {
      setError(String(err))
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 size={24} className="animate-spin text-[#006a37]" />
      </div>
    )
  }

  const playingCount = Object.values(stats).filter(s => s.played).length

  return (
    <form onSubmit={handleSubmit} className="space-y-6 pb-8 max-w-3xl">

      {/* Header */}
      <div className="flex items-center justify-between">
        <Link href={`/partidos/${id}`} className="flex items-center gap-1.5 text-[#5f5e5e] hover:text-[#1a1c1c] text-sm font-bold transition-colors" style={{ fontFamily: HL }}>
          <ArrowLeft size={16} />
          Volver al partido
        </Link>
        <button
          type="submit"
          disabled={saving}
          className="flex items-center gap-2 bg-[#006a37] hover:opacity-90 text-white text-xs font-black uppercase tracking-wider px-5 py-2.5 rounded-xl transition-opacity disabled:opacity-50"
          style={{ fontFamily: HL }}
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
          {saving ? 'Guardando...' : 'Guardar cambios'}
        </button>
      </div>

      {success && (
        <div className="bg-[#87faaa] text-[#00210d] px-4 py-3 rounded-xl text-sm font-bold" style={{ fontFamily: HL }}>
          ✓ Guardado correctamente. Redirigiendo...
        </div>
      )}
      {error && (
        <div className="bg-[#ffdad6] text-[#93000a] px-4 py-3 rounded-xl text-sm font-bold">{error}</div>
      )}

      {/* Match info */}
      <div className="bg-white rounded-2xl p-6 shadow-sm">
        <h2 className="font-black text-base uppercase tracking-tight text-[#1a1c1c] mb-5" style={{ fontFamily: HL }}>
          Datos del Partido
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>Fecha</label>
            <input type="date" value={date} onChange={e => setDate(e.target.value)}
              className="w-full bg-[#f3f3f3] text-[#1a1c1c] px-4 py-3 rounded-xl text-sm font-semibold border-0 focus:ring-2 focus:ring-[#006a37] outline-none" />
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>Hora</label>
            <input type="text" placeholder="ej: 20:00" value={time} onChange={e => setTime(e.target.value)}
              className="w-full bg-[#f3f3f3] text-[#1a1c1c] px-4 py-3 rounded-xl text-sm font-semibold border-0 focus:ring-2 focus:ring-[#006a37] outline-none" />
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>Rival</label>
            <input type="text" value={opponent} onChange={e => setOpponent(e.target.value)} required
              className="w-full bg-[#f3f3f3] text-[#1a1c1c] px-4 py-3 rounded-xl text-sm font-semibold border-0 focus:ring-2 focus:ring-[#006a37] outline-none" />
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>Local / Visitante</label>
            <select value={homeAway} onChange={e => setHomeAway(e.target.value)}
              className="w-full bg-[#f3f3f3] text-[#1a1c1c] px-4 py-3 rounded-xl text-sm font-semibold border-0 focus:ring-2 focus:ring-[#006a37] outline-none">
              <option value="local">Local</option>
              <option value="visitante">Visitante</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>Cancha / Estadio</label>
            <input type="text" value={venue} onChange={e => setVenue(e.target.value)}
              className="w-full bg-[#f3f3f3] text-[#1a1c1c] px-4 py-3 rounded-xl text-sm font-semibold border-0 focus:ring-2 focus:ring-[#006a37] outline-none" />
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>Torneo</label>
            <input type="text" value={tournament} onChange={e => setTournament(e.target.value)}
              className="w-full bg-[#f3f3f3] text-[#1a1c1c] px-4 py-3 rounded-xl text-sm font-semibold border-0 focus:ring-2 focus:ring-[#006a37] outline-none" />
          </div>
          <div>
            <label className="block text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>Resultado</label>
            <select value={result} onChange={e => setResult(e.target.value)}
              className="w-full bg-[#f3f3f3] text-[#1a1c1c] px-4 py-3 rounded-xl text-sm font-semibold border-0 focus:ring-2 focus:ring-[#006a37] outline-none">
              <option value="pendiente">Pendiente</option>
              <option value="ganado">Ganado</option>
              <option value="empate">Empate</option>
              <option value="perdido">Perdido</option>
            </select>
          </div>
          {result !== 'pendiente' && (
            <>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>Goles a favor</label>
                <input type="number" min="0" value={goalsFor} onChange={e => setGoalsFor(e.target.value)}
                  className="w-full bg-[#f3f3f3] text-[#1a1c1c] px-4 py-3 rounded-xl text-sm font-semibold border-0 focus:ring-2 focus:ring-[#006a37] outline-none" />
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>Goles en contra</label>
                <input type="number" min="0" value={goalsAgainst} onChange={e => setGoalsAgainst(e.target.value)}
                  className="w-full bg-[#f3f3f3] text-[#1a1c1c] px-4 py-3 rounded-xl text-sm font-semibold border-0 focus:ring-2 focus:ring-[#006a37] outline-none" />
              </div>
            </>
          )}
        </div>
        <div className="mt-4">
          <label className="block text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>
            Link de fotos (Google Drive)
          </label>
          <input type="url" placeholder="https://drive.google.com/drive/folders/..." value={driveUrl} onChange={e => setDriveUrl(e.target.value)}
            className="w-full bg-[#f3f3f3] text-[#1a1c1c] px-4 py-3 rounded-xl text-sm font-semibold border-0 focus:ring-2 focus:ring-[#006a37] outline-none" />
        </div>
        <div className="mt-4">
          <label className="block text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>Notas</label>
          <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2}
            className="w-full bg-[#f3f3f3] text-[#1a1c1c] px-4 py-3 rounded-xl text-sm font-semibold border-0 focus:ring-2 focus:ring-[#006a37] outline-none resize-none" />
        </div>
      </div>

      {/* Player stats */}
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-[#f3f3f3]">
          <h2 className="font-black text-base uppercase tracking-tight text-[#1a1c1c]" style={{ fontFamily: HL }}>
            Plantel del partido
          </h2>
          <span className="text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] bg-[#eeeeee] px-2.5 py-1 rounded-full" style={{ fontFamily: HL }}>
            {playingCount} jugadores
          </span>
        </div>
        <div className="divide-y divide-[#f3f3f3]">
          {players.map(player => {
            const s = stats[player.id] ?? { player_id: player.id, played: false, goals: 0, assists: 0, yellow_cards: 0, red_cards: 0 }
            return (
              <div key={player.id} className={`px-6 py-3 transition-colors ${s.played ? 'bg-[#f9f9f9]' : ''}`}>
                <div className="flex items-center gap-3">
                  {/* Played checkbox */}
                  <label className="flex items-center gap-2 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={s.played}
                      onChange={e => updateStat(player.id, 'played', e.target.checked)}
                      className="w-4 h-4 rounded accent-[#006a37]"
                    />
                    <span className="font-bold text-sm text-[#1a1c1c]">{player.name}</span>
                    {player.position && (
                      <span className="text-[10px] text-[#5f5e5e] uppercase tracking-wider" style={{ fontFamily: HL }}>
                        {player.position}
                      </span>
                    )}
                  </label>

                  {/* Stats inputs - only show if played */}
                  {s.played && (
                    <div className="flex items-center gap-2">
                      {[
                        { label: '⚽', field: 'goals' as keyof PlayerStat },
                        { label: '🎯', field: 'assists' as keyof PlayerStat },
                        { label: '🟨', field: 'yellow_cards' as keyof PlayerStat },
                        { label: '🟥', field: 'red_cards' as keyof PlayerStat },
                      ].map(({ label, field }) => (
                        <div key={field} className="flex items-center gap-1">
                          <span className="text-sm">{label}</span>
                          <input
                            type="number"
                            min="0"
                            max="9"
                            value={s[field] as number}
                            onChange={e => updateStat(player.id, field, parseInt(e.target.value) || 0)}
                            className="w-10 bg-[#eeeeee] text-[#1a1c1c] text-center px-1 py-1 rounded-lg text-sm font-black border-0 focus:ring-1 focus:ring-[#006a37] outline-none"
                            style={{ fontFamily: HL }}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

    </form>
  )
}
