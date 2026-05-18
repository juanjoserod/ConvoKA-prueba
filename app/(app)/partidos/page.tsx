import { createClient } from '@/lib/supabase/server'
import PartidosClient from '@/components/PartidosClient'

const HL = "Space Grotesk, sans-serif"

export default async function PartidosPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const [{ data: matches }, { data: profile }] = await Promise.all([
    supabase
      .from('matches')
      .select('id, date, result, opponent, home_away, goals_for, goals_against, venue, time, tournament, opponent_logo, stats:match_stats(goals, assists, player:profiles(name))')
      .order('date', { ascending: false }),
    user
      ? supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  type RawMatch = {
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
    stats: Array<{
      goals: number
      assists: number
      player: { name: string } | null
    }>
  }

  const safeMatches: RawMatch[] = (matches ?? []).map(m => ({
    id: m.id as string,
    date: m.date as string,
    result: m.result as string,
    opponent: m.opponent as string,
    home_away: m.home_away as string,
    goals_for: (m.goals_for as number | null) ?? null,
    goals_against: (m.goals_against as number | null) ?? null,
    venue: (m.venue as string | null) ?? null,
    time: (m.time as string | null) ?? null,
    tournament: (m.tournament as string | null) ?? null,
    opponent_logo: (m.opponent_logo as string | null) ?? null,
    stats: ((m.stats as Array<{
      goals: number
      assists: number
      player: Array<{ name: string }> | { name: string } | null
    }> | null) ?? []).map((stat) => ({
      goals: stat.goals,
      assists: stat.assists,
      player: Array.isArray(stat.player) ? (stat.player[0] ?? null) : (stat.player ?? null),
    })),
  }))

  return (
    <div className="space-y-8 pb-8">

      {/* Header */}
      <div>
        <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#006a37]" style={{ fontFamily: HL }}>
          TEMPORADA 2026
        </span>
        <h1 className="text-4xl md:text-5xl font-black tracking-tighter text-[#1a1c1c] mt-1" style={{ fontFamily: HL }}>
          Estadísticas y <span className="text-[#006a37]">Partidos</span>
        </h1>
      </div>

      <PartidosClient matches={safeMatches} isAdmin={profile?.role === 'admin'} />
    </div>
  )
}
