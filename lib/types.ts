export type Role = 'admin' | 'jugador'
export type Position = 'Arquero' | 'Defensa' | 'Mediocampista' | 'Delantero'
export type MatchResult = 'ganado' | 'perdido' | 'empate' | 'pendiente'

export interface Profile {
  id: string
  name: string
  nickname: string | null
  position: Position | null
  dorsal: number | null
  photo_url: string | null
  role: Role
  created_at: string
}

export interface Season {
  id: string
  name: string
  liga_pro_id: number | null
  start_date: string
  end_date: string | null
  active: boolean
}

export interface Match {
  id: string
  season_id: string
  date: string
  time: string | null
  venue: string | null
  opponent: string
  home_away: 'local' | 'visitante'
  goals_for: number | null
  goals_against: number | null
  result: MatchResult
  notes: string | null
  season?: Season
  stats?: MatchStat[]
}

export interface MatchStat {
  id: string
  match_id: string
  player_id: string
  goals: number
  assists: number
  yellow_cards: number
  red_cards: number
  played: boolean
  player?: Profile
}

export interface Payment {
  id: string
  player_id: string
  month: string
  amount: number
  paid: boolean
  paid_date: string | null
  notes: string | null
  player?: Profile
}

export interface Photo {
  id: string
  match_id: string | null
  url: string
  caption: string | null
  uploaded_at: string
  match?: Match
}
