import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import Link from 'next/link'
import { MapPin, Clock, FolderOpen, Pencil, ArrowLeft } from 'lucide-react'
import { getTeamLogo } from '@/lib/team-logos'

const HL = "Space Grotesk, sans-serif"
const CLUB_LOGO = '/club-logo.png'

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  if (date.getDay() === 0) date.setDate(date.getDate() + 1) // Sun → Mon
  return date
}

const resultConfig: Record<string, { bg: string; text: string; label: string }> = {
  ganado: { bg: 'bg-[#87faaa]', text: 'text-[#00210d]', label: 'Victoria' },
  perdido: { bg: 'bg-[#ffdad6]', text: 'text-[#93000a]', label: 'Derrota' },
  empate: { bg: 'bg-[#e5e2e1]', text: 'text-[#474646]', label: 'Empate' },
  pendiente: { bg: 'bg-[#eeeeee]', text: 'text-[#5f5e5e]', label: 'Próximo' },
}

export default async function PartidoDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  const { data: currentProfile } = await supabase.from('profiles').select('role').eq('id', user!.id).single()
  const isAdmin = currentProfile?.role === 'admin'

  const [{ data: match }, { data: stats }, { data: photos }] = await Promise.all([
    supabase.from('matches').select('*').eq('id', id).single(),
    supabase
      .from('match_stats')
      .select('*, player:profiles(id, name, nickname, position, dorsal, photo_url)')
      .eq('match_id', id)
      .eq('played', true)
      .order('player(name)'),
    supabase
      .from('photos')
      .select('id, url, caption, sort_order, uploaded_at')
      .eq('match_id', id)
      .order('sort_order', { ascending: true })
      .order('uploaded_at', { ascending: false }),
  ])

  if (!match) notFound()

  const rc = resultConfig[match.result] ?? resultConfig.pendiente
  const isPending = match.result === 'pendiente'

  const scorers = stats?.filter(s => s.goals > 0) ?? []
  const assisters = stats?.filter(s => s.assists > 0) ?? []
  const yellowCards = stats?.filter(s => s.yellow_cards > 0) ?? []
  const redCards = stats?.filter(s => s.red_cards > 0) ?? []
  const totalGoals = scorers.reduce((a, s) => a + s.goals, 0)
  const totalAssists = assisters.reduce((a, s) => a + s.assists, 0)

  return (
    <div className="space-y-6 pb-8 max-w-4xl">

      {/* Back + admin */}
      <div className="flex items-center justify-between">
        <Link href="/partidos" className="flex items-center gap-1.5 text-[#5f5e5e] hover:text-[#1a1c1c] text-sm font-bold transition-colors" style={{ fontFamily: HL }}>
          <ArrowLeft size={16} strokeWidth={2.5} />
          Volver
        </Link>
        {isAdmin && (
          <Link
            href={`/admin/partidos/${id}/editar`}
            className="flex items-center gap-1.5 bg-[#006a37] hover:opacity-90 text-white text-xs font-black uppercase tracking-wider px-4 py-2 rounded-xl transition-opacity"
            style={{ fontFamily: HL }}
          >
            <Pencil size={13} strokeWidth={2.5} />
            Editar partido
          </Link>
        )}
      </div>

      {/* Match hero card */}
      <div className="bg-white rounded-2xl p-7 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <span className={`text-xs font-black uppercase tracking-wider px-3 py-1 rounded-full ${rc.bg} ${rc.text}`} style={{ fontFamily: HL }}>
            {rc.label}
          </span>
          <div className="text-right">
            <p className="font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
              {format(parseLocalDate(match.date), "EEEE d 'de' MMMM yyyy", { locale: es })}
            </p>
            {match.time && (
              <p className="text-[10px] text-[#5f5e5e] uppercase tracking-widest font-bold" style={{ fontFamily: HL }}>
                {match.time} HS
              </p>
            )}
          </div>
        </div>

        {/* Teams + score */}
        <div className="flex items-center justify-around py-4">
          <div className="text-center">
            <div className="w-20 h-20 rounded-full overflow-hidden mx-auto mb-3 bg-white flex items-center justify-center shadow-sm border border-[#eeeeee]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={CLUB_LOGO} alt="Mi Club" className="w-full h-full object-contain" />
            </div>
            <p className="font-black text-xl uppercase text-[#1a1c1c]" style={{ fontFamily: HL }}>Mi Club</p>
            <p className="text-xs text-[#5f5e5e] uppercase tracking-widest font-bold" style={{ fontFamily: HL }}>
              {match.home_away === 'local' ? 'Local' : 'Visitante'}
            </p>
          </div>

          {isPending ? (
            <div className="text-5xl font-black text-[#e2e2e2] px-8" style={{ fontFamily: HL }}>VS</div>
          ) : (
            <div className="flex items-center gap-3 bg-[#1a1c1c] rounded-2xl px-8 py-4">
              <span className="text-5xl font-black text-white" style={{ fontFamily: HL }}>{match.goals_for}</span>
              <span className="text-2xl text-[#5f5e5e] font-bold">-</span>
              <span className="text-5xl font-black text-white" style={{ fontFamily: HL }}>{match.goals_against}</span>
            </div>
          )}

          <div className="text-center">
            <div className="w-20 h-20 rounded-full overflow-hidden mx-auto mb-3 bg-[#eeeeee] flex items-center justify-center shadow-sm border border-[#eeeeee]">
              {(match.opponent_logo || getTeamLogo(match.opponent)) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={(match.opponent_logo || getTeamLogo(match.opponent))!} alt={match.opponent} className="w-full h-full object-contain p-1" />
              ) : (
                <span className="text-xl font-black text-[#5f5e5e]" style={{ fontFamily: HL }}>
                  {match.opponent.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <p className="font-black text-xl uppercase text-[#1a1c1c]" style={{ fontFamily: HL }}>{match.opponent}</p>
            <p className="text-xs text-[#5f5e5e] uppercase tracking-widest font-bold" style={{ fontFamily: HL }}>
              {match.home_away === 'local' ? 'Visitante' : 'Local'}
            </p>
          </div>
        </div>

        {/* Meta info */}
        <div className="flex flex-wrap items-center gap-4 pt-5 border-t border-[#f3f3f3] mt-4">
          {match.venue && (
            <span className="flex items-center gap-1.5 text-sm text-[#5f5e5e]">
              <MapPin size={14} className="text-[#006a37]" />
              {match.venue}
            </span>
          )}
          {match.time && (
            <span className="flex items-center gap-1.5 text-sm text-[#5f5e5e]">
              <Clock size={14} className="text-[#006a37]" />
              {match.time}
            </span>
          )}
          {match.tournament && (
            <span className="bg-[#f3f3f3] text-[#5f5e5e] text-xs font-black uppercase tracking-wider px-3 py-1 rounded-full" style={{ fontFamily: HL }}>
              {match.tournament}
            </span>
          )}
          {match.drive_folder_url && (
            <a
              href={match.drive_folder_url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 bg-[#87faaa] text-[#00210d] text-xs font-black uppercase tracking-wider px-3 py-1.5 rounded-full hover:opacity-80 transition-opacity"
              style={{ fontFamily: HL }}
            >
              <FolderOpen size={13} strokeWidth={2.5} />
              Fotos del partido
            </a>
          )}
        </div>

        {match.notes && (
          <div className="mt-4 p-4 bg-[#f3f3f3] rounded-xl">
            <p className="text-sm text-[#5f5e5e]">{match.notes}</p>
          </div>
        )}
      </div>

      {/* Stats summary (if played) */}
      {!isPending && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl p-5 shadow-sm text-center">
            <p className="text-3xl font-black text-[#006a37]" style={{ fontFamily: HL }}>{stats?.length ?? 0}</p>
            <p className="text-[10px] text-[#5f5e5e] uppercase tracking-widest font-black mt-1" style={{ fontFamily: HL }}>Jugadores</p>
          </div>
          <div className="bg-white rounded-2xl p-5 shadow-sm text-center">
            <p className="text-3xl font-black text-[#006a37]" style={{ fontFamily: HL }}>{totalGoals}</p>
            <p className="text-[10px] text-[#5f5e5e] uppercase tracking-widest font-black mt-1" style={{ fontFamily: HL }}>Goles</p>
          </div>
          <div className="bg-white rounded-2xl p-5 shadow-sm text-center">
            <p className="text-3xl font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>{totalAssists}</p>
            <p className="text-[10px] text-[#5f5e5e] uppercase tracking-widest font-black mt-1" style={{ fontFamily: HL }}>Asistencias</p>
          </div>
          <div className="bg-white rounded-2xl p-5 shadow-sm text-center">
            <p className="text-3xl font-black text-[#ba1a1a]" style={{ fontFamily: HL }}>{yellowCards.length + redCards.length}</p>
            <p className="text-[10px] text-[#5f5e5e] uppercase tracking-widest font-black mt-1" style={{ fontFamily: HL }}>Tarjetas</p>
          </div>
        </div>
      )}

      {/* Players who played */}
      {stats && stats.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-[#f3f3f3]">
            <h2 className="font-black text-base uppercase tracking-tight text-[#1a1c1c]" style={{ fontFamily: HL }}>
              Plantel del partido
            </h2>
          </div>
          <div className="divide-y divide-[#f3f3f3]">
            {stats.map(s => {
              const player = s.player as { id: string; name: string; nickname: string | null; position: string | null; dorsal: number | null; photo_url: string | null }
              return (
                <div key={s.id} className="flex items-center justify-between px-6 py-4 hover:bg-[#f9f9f9] transition-colors">
                  <div className="flex items-center gap-3">
                    <Link href={`/jugadores/${player.id}`}>
                      <div className="w-10 h-10 rounded-full overflow-hidden shrink-0 bg-[#eeeeee] flex items-center justify-center hover:ring-2 hover:ring-[#006a37] transition-all">
                        {player.photo_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={player.photo_url} alt={player.name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xs font-black text-[#5f5e5e]" style={{ fontFamily: HL }}>
                            {player.dorsal ?? player.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                    </Link>
                    <div>
                      <Link href={`/jugadores/${player.id}`}>
                        <p className="font-bold text-sm text-[#1a1c1c] hover:text-[#006a37] transition-colors">{player.name}</p>
                      </Link>
                      {player.position && (
                        <p className="text-[10px] text-[#5f5e5e] uppercase tracking-wider font-bold" style={{ fontFamily: HL }}>
                          {player.position}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {s.goals > 0 && (
                      <span className="bg-[#87faaa] text-[#00210d] text-[10px] font-black px-2.5 py-1 rounded-full" style={{ fontFamily: HL }}>
                        ⚽ {s.goals}
                      </span>
                    )}
                    {s.assists > 0 && (
                      <span className="bg-[#e5e2e1] text-[#474646] text-[10px] font-black px-2.5 py-1 rounded-full" style={{ fontFamily: HL }}>
                        🎯 {s.assists}
                      </span>
                    )}
                    {s.yellow_cards > 0 && (
                      <span className="bg-yellow-100 text-yellow-800 text-[10px] font-black px-2.5 py-1 rounded-full" style={{ fontFamily: HL }}>
                        🟨 {s.yellow_cards}
                      </span>
                    )}
                    {s.red_cards > 0 && (
                      <span className="bg-[#ffdad6] text-[#93000a] text-[10px] font-black px-2.5 py-1 rounded-full" style={{ fontFamily: HL }}>
                        🟥 {s.red_cards}
                      </span>
                    )}
                    {s.goals === 0 && s.assists === 0 && s.yellow_cards === 0 && s.red_cards === 0 && (
                      <span className="text-[10px] text-[#5f5e5e] font-bold uppercase tracking-widest" style={{ fontFamily: HL }}>Jugó</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Scorers detail */}
      {scorers.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-[#f3f3f3]">
            <h2 className="font-black text-base uppercase tracking-tight text-[#1a1c1c]" style={{ fontFamily: HL }}>
              ⚽ Goleadores
            </h2>
          </div>
          <div className="divide-y divide-[#f3f3f3]">
            {scorers.sort((a, b) => b.goals - a.goals).map((s, i) => {
              const player = s.player as { id: string; name: string }
              return (
                <div key={s.id} className="flex items-center justify-between px-6 py-4">
                  <div className="flex items-center gap-3">
                    <span className="text-lg font-black text-[#5f5e5e] w-6" style={{ fontFamily: HL }}>{i + 1}</span>
                    <Link href={`/jugadores/${player.id}`}>
                      <p className="font-bold text-sm text-[#1a1c1c] hover:text-[#006a37] transition-colors">{player.name}</p>
                    </Link>
                  </div>
                  <span className="text-2xl font-black text-[#006a37]" style={{ fontFamily: HL }}>{s.goals}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Empty state for admin */}
      {isAdmin && stats?.length === 0 && !isPending && (
        <div className="bg-white rounded-2xl p-8 shadow-sm text-center">
          <p className="text-[#5f5e5e] mb-3">No hay datos de jugadores para este partido</p>
          <Link
            href={`/admin/partidos/${id}/editar`}
            className="inline-flex items-center gap-2 bg-[#006a37] text-white text-xs font-black uppercase tracking-wider px-5 py-2.5 rounded-xl hover:opacity-90 transition-opacity"
            style={{ fontFamily: HL }}
          >
            <Pencil size={13} />
            Cargar datos del partido
          </Link>
        </div>
      )}

      {/* Match photos gallery */}
      {photos && photos.length > 0 && (
        <div>
          <div className="flex items-center gap-3 mb-5">
            <span className="w-8 h-0.5 bg-[#006a37] rounded-full" />
            <h2 className="font-black text-lg uppercase tracking-tight text-[#1a1c1c]" style={{ fontFamily: HL }}>
              Fotos del Partido
            </h2>
            <span className="text-xs text-[#5f5e5e] font-bold">({photos.length} fotos)</span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {photos.map(photo => (
              <div key={photo.id} className="aspect-square rounded-xl overflow-hidden bg-[#eeeeee] group cursor-pointer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.url}
                  alt={photo.caption ?? 'Foto del partido'}
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                />
              </div>
            ))}
          </div>
        </div>
      )}

    </div>
  )
}
