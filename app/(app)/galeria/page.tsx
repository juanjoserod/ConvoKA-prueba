import { createClient } from '@/lib/supabase/server'
import GaleriaClient from '@/components/GaleriaClient'

export interface Photo {
  id: string
  url: string
  caption: string | null
  category: string
  match_id: string | null
  uploaded_at: string
  sort_order: number
  match: { date: string; opponent: string; result: string } | null
  photo_players?: {
    detected_dorsal: number | null
    profiles: { id: string; name: string; nickname: string | null; photo_url: string | null } | null
  }[]
}

type RawPhoto = {
  id: string
  url: string
  caption: string | null
  category: string
  match_id: string | null
  uploaded_at: string
  sort_order: number
  match?: Array<{ date: string; opponent: string; result: string }> | { date: string; opponent: string; result: string } | null
  photo_players?: Array<{
    detected_dorsal: number | null
    profiles?: Array<{ id: string; name: string; nickname: string | null; photo_url: string | null }> | { id: string; name: string; nickname: string | null; photo_url: string | null } | null
  }>
}

function sortPhotosByEventDate(photos: Photo[]) {
  return [...photos].sort((a, b) => {
    const aDate = a.match?.date ? new Date(`${a.match.date}T12:00:00`).getTime() : new Date(a.uploaded_at).getTime()
    const bDate = b.match?.date ? new Date(`${b.match.date}T12:00:00`).getTime() : new Date(b.uploaded_at).getTime()
    if (bDate !== aDate) return bDate - aDate

    if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order

    return new Date(b.uploaded_at).getTime() - new Date(a.uploaded_at).getTime()
  })
}

function normalisePhoto(photo: RawPhoto): Photo {
  return {
    ...photo,
    match: Array.isArray(photo.match) ? (photo.match[0] ?? null) : (photo.match ?? null),
    photo_players: (photo.photo_players ?? []).map((tag) => ({
      ...tag,
      profiles: Array.isArray(tag.profiles) ? (tag.profiles[0] ?? null) : (tag.profiles ?? null),
    })),
  }
}

export default async function GaleriaPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { data: profile } = user
    ? await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
    : { data: null }

  const { data: photos } = await supabase
    .from('photos')
    .select('id, url, caption, category, match_id, uploaded_at, sort_order, match:matches(date, opponent, result), photo_players(detected_dorsal, profiles(id, name, nickname, photo_url))')
    .order('sort_order', { ascending: true })
    .order('uploaded_at', { ascending: false })
    .limit(500)

  return (
    <GaleriaClient
      photos={sortPhotosByEventDate(((photos ?? []) as RawPhoto[]).map(normalisePhoto))}
      isAdmin={profile?.role === 'admin'}
    />
  )
}
