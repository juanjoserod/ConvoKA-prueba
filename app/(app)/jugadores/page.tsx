import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import { UserPlus } from 'lucide-react'
import JugadoresGrid, { PlayerRow } from '@/components/JugadoresGrid'

const HL = "Space Grotesk, sans-serif"

export default async function JugadoresPage() {
  const supabase = await createClient()
  const { data: authData } = await supabase.auth.getUser()

  const [{ data: players }, { data: stats }, { data: currentMonthPayments }, { data: currentProfile }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, name, nickname, position, dorsal, photo_url, fichaje_pago')
      .eq('role', 'jugador')
      .order('name'),
    supabase
      .from('match_stats')
      .select('player_id, goals, assists, played, match:matches(tournament)')
      .eq('played', true),
    supabase.from('payments').select('player_id, paid').eq('month', new Date().toISOString().slice(0, 7)),
    authData.user?.id
      ? supabase.from('profiles').select('role').eq('id', authData.user.id).maybeSingle()
      : Promise.resolve({ data: null }),
  ])
  const isAdmin = currentProfile?.role === 'admin'

  type StatRow = {
    player_id: string
    goals: number
    assists: number
    played: boolean
    match: { tournament: string | null } | null
  }

  const statsByPlayer: Record<string, { goals: number; assists: number; played: number }> = {}
  const statsByPlayerAndTournament: Record<string, Record<string, { goals: number; assists: number; played: number }>> = {}

  ;(stats as StatRow[] | null)?.forEach(s => {
    if (!statsByPlayer[s.player_id]) {
      statsByPlayer[s.player_id] = { goals: 0, assists: 0, played: 0 }
    }
    statsByPlayer[s.player_id].goals += s.goals
    statsByPlayer[s.player_id].assists += s.assists
    statsByPlayer[s.player_id].played += 1

    const tournament = s.match?.tournament
    if (tournament) {
      if (!statsByPlayerAndTournament[s.player_id]) {
        statsByPlayerAndTournament[s.player_id] = {}
      }
      if (!statsByPlayerAndTournament[s.player_id][tournament]) {
        statsByPlayerAndTournament[s.player_id][tournament] = { goals: 0, assists: 0, played: 0 }
      }
      statsByPlayerAndTournament[s.player_id][tournament].goals += s.goals
      statsByPlayerAndTournament[s.player_id][tournament].assists += s.assists
      statsByPlayerAndTournament[s.player_id][tournament].played += 1
    }
  })

  const paymentByPlayer: Record<string, boolean> = {}
  currentMonthPayments?.forEach(p => { paymentByPlayer[p.player_id] = p.paid })

  const playerRows: PlayerRow[] = (players ?? []).map(p => ({
    id: p.id,
    name: p.name,
    nickname: p.nickname ?? null,
    position: p.position ?? null,
    dorsal: p.dorsal ?? null,
    photo_url: p.photo_url ?? null,
    stats: statsByPlayer[p.id] ?? { goals: 0, assists: 0, played: 0 },
    paid: paymentByPlayer[p.id],
    fichaje_pago: p.fichaje_pago ?? false,
    statsByTournament: statsByPlayerAndTournament[p.id] ?? {},
  }))

  return (
    <div className="space-y-8 pb-8">

      {/* Header */}
      <div className="flex items-end justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#006a37]" style={{ fontFamily: HL }}>
            TEMPORADA 2026
          </span>
          <h1 className="text-4xl md:text-5xl font-black tracking-tighter text-[#1a1c1c] mt-1" style={{ fontFamily: HL }}>
            Nuestro <span className="text-[#006a37]">Plantel</span>
          </h1>
        </div>
        {isAdmin && (
          <Link
            href="/admin/jugadores/nuevo"
            className="flex items-center gap-2 bg-[#006a37] hover:opacity-90 text-white text-xs font-black uppercase tracking-wider px-5 py-2.5 rounded-xl transition-opacity shadow-sm"
            style={{ fontFamily: HL }}
          >
            <UserPlus size={15} strokeWidth={2.5} />
            Nuevo jugador
          </Link>
        )}
      </div>

      {playerRows.length > 0 ? (
        <JugadoresGrid players={playerRows} isAdmin={isAdmin} />
      ) : (
        <div className="text-center py-20 bg-white rounded-2xl shadow-sm">
          <div className="w-16 h-16 bg-[#eeeeee] rounded-full flex items-center justify-center mx-auto mb-4">
            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#5f5e5e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          </div>
          <p className="font-black text-[#1a1c1c] mb-1" style={{ fontFamily: HL }}>No hay jugadores cargados</p>
          <p className="text-sm text-[#5f5e5e]">Agregá jugadores desde el panel admin o importá por WhatsApp</p>
        </div>
      )}
    </div>
  )
}
