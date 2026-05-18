'use client'

import { useState, useMemo, useEffect, useCallback } from 'react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'

const HL = 'Space Grotesk, sans-serif'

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

type FilterKey = 'todos' | 'partido' | 'evento' | 'institucional'

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'todos',         label: 'Todos' },
  { key: 'partido',       label: 'Últimos Partidos' },
  { key: 'evento',        label: 'Eventos' },
  { key: 'institucional', label: 'Institucional' },
]

interface Props {
  photos: Photo[]
  isAdmin?: boolean
}

function getPhotoGroupTimestamp(photo: Photo) {
  if (photo.match?.date) return new Date(`${photo.match.date}T12:00:00`).getTime()
  return new Date(photo.uploaded_at).getTime()
}

function sortPhotosByEventDate(photos: Photo[]) {
  return [...photos].sort((a, b) => {
    const dateDiff = getPhotoGroupTimestamp(b) - getPhotoGroupTimestamp(a)
    if (dateDiff !== 0) return dateDiff

    const orderDiff = (a.sort_order ?? 0) - (b.sort_order ?? 0)
    if (orderDiff !== 0) return orderDiff

    return new Date(b.uploaded_at).getTime() - new Date(a.uploaded_at).getTime()
  })
}

function getTaggedPlayers(photo: Photo) {
  return (photo.photo_players ?? [])
    .map(tag => tag.profiles)
    .filter((player): player is NonNullable<typeof player> => Boolean(player))
}

function PhotoTagFooter({ photo }: { photo: Photo }) {
  const players = getTaggedPlayers(photo)
  const hasTags = players.length > 0

  return (
    <div className={`absolute inset-x-0 bottom-0 px-3 py-2 text-[10px] font-black tracking-wide transition-opacity ${
      hasTags
        ? 'bg-[#006a37]/95 text-white opacity-100'
        : 'bg-black/45 text-white/80 opacity-0 group-hover:opacity-100'
    }`}>
      {hasTags
        ? `Detectados: ${players.map(player => player.nickname || player.name).join(', ')}`
        : 'Sin jugadores etiquetados'}
    </div>
  )
}

export default function GaleriaClient({ photos: initialPhotos, isAdmin = false }: Props) {
  const [photos, setPhotos]           = useState<Photo[]>(() => sortPhotosByEventDate(initialPhotos))
  const [activeFilter, setActiveFilter] = useState<FilterKey>('todos')
  const [lightbox, setLightbox]       = useState<{ photos: Photo[]; index: number } | null>(null)
  const [showTagFooters, setShowTagFooters] = useState(false)

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setShowTagFooters(true))
    return () => window.cancelAnimationFrame(frame)
  }, [])

  // ── Keyboard handler for lightbox ──────────────────────────────────────────
  useEffect(() => {
    if (!lightbox) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape')     setLightbox(null)
      if (e.key === 'ArrowRight') setLightbox(lb => lb && lb.index < lb.photos.length - 1 ? { ...lb, index: lb.index + 1 } : lb)
      if (e.key === 'ArrowLeft')  setLightbox(lb => lb && lb.index > 0 ? { ...lb, index: lb.index - 1 } : lb)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [lightbox])

  // ── Filtered photos ────────────────────────────────────────────────────────
  const filtered = useMemo(
    () => (activeFilter === 'todos'
      ? photos
      : photos.filter((photo) => photo.category === activeFilter)),
    [activeFilter, photos],
  )

  // ── Grouping + sort by match date DESC ───────────────────────────────────
  const grouped = useMemo(() => {
    const groups: Map<string, Photo[]> = new Map()
    filtered.forEach((photo) => {
      const key = photo.match_id
        ? `match_${photo.match_id}`
        : format(new Date(photo.uploaded_at), 'yyyy-MM')
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(photo)
    })
    return groups
  }, [filtered])

  // Sort groups: match groups by match date DESC, then month groups DESC
  const sortedGroups = useMemo(
    () =>
      [...grouped.entries()].sort(([, photosA], [, photosB]) => {
        const dateA = photosA[0] ? getPhotoGroupTimestamp(photosA[0]) : 0
        const dateB = photosB[0] ? getPhotoGroupTimestamp(photosB[0]) : 0
        return dateB - dateA
      }),
    [grouped],
  )

  // ── Reorder ────────────────────────────────────────────────────────────────
  const reorder = useCallback(async (id: string, currentOrder: number, direction: 'up' | 'down') => {
    const newOrder = direction === 'up' ? currentOrder - 1 : currentOrder + 1
    const res = await fetch(`/api/photos/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sort_order: newOrder }),
    })
    if (!res.ok) return
    // Refresh photos from server
    const refresh = await fetch('/api/photos?limit=500')
    if (refresh.ok) {
      const data = await refresh.json()
      setPhotos(sortPhotosByEventDate(data.photos ?? []))
    }
  }, [])

  // ── Lightbox open helper ───────────────────────────────────────────────────
  const openLightbox = (groupPhotos: Photo[], index: number) => {
    setLightbox({ photos: groupPhotos, index })
  }

  const totalPhotos = photos.length

  return (
    <div className="space-y-10 pb-8">

      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <span className="w-10 h-1 bg-[#006a37] rounded-full block" />
          <span className="text-xs font-black uppercase tracking-[0.2em] text-[#006a37]" style={{ fontFamily: HL }}>
            Archivo Visual
          </span>
        </div>
        <h1 className="text-5xl md:text-7xl font-black tracking-tighter text-[#1a1c1c] leading-[0.9] mb-4" style={{ fontFamily: HL }}>
          Galería de Fotos
        </h1>
        <p className="text-[#5f5e5e] text-base max-w-xl">
          {totalPhotos > 0
            ? `${totalPhotos} fotos del club. Reviví los mejores momentos de Mi Club.`
            : 'Los mejores momentos de Mi Club. Las fotos se agregan automáticamente por WhatsApp.'}
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        {FILTERS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setActiveFilter(key)}
            className={`px-5 py-2.5 rounded-full text-sm font-black tracking-tight transition-all active:scale-95 ${
              activeFilter === key
                ? 'bg-[#006a37] text-white'
                : 'bg-[#f3f3f3] text-[#5f5e5e] hover:bg-[#eeeeee]'
            }`}
            style={{ fontFamily: HL }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Content */}
      {grouped.size > 0 ? (
        sortedGroups.map(([key, groupPhotos]) => {
          const first = groupPhotos[0]
          const isMatch = key.startsWith('match_')
          const groupTitle = isMatch && first.match
            ? `vs ${first.match.opponent} · ${format(new Date(first.match.date), "d 'de' MMMM", { locale: es })}`
            : format(new Date(key + '-01'), 'MMMM yyyy', { locale: es })

          return (
            <div key={key}>
              <div className="flex items-center gap-3 mb-5">
                <span className="w-8 h-0.5 bg-[#006a37] rounded-full" />
                <h2 className="font-black text-lg uppercase tracking-tight text-[#1a1c1c] capitalize" style={{ fontFamily: HL }}>
                  {groupTitle}
                </h2>
              </div>

              {groupPhotos.length === 1 ? (
                /* Single photo - large */
                <div
                  className="relative aspect-[16/7] rounded-2xl overflow-hidden bg-[#eeeeee] group cursor-pointer"
                  onClick={() => openLightbox(groupPhotos, 0)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={groupPhotos[0].url}
                    alt={groupPhotos[0].caption ?? 'Foto del club'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-6">
                    {groupPhotos[0].caption && (
                      <p className="text-white font-black text-xl" style={{ fontFamily: HL }}>{groupPhotos[0].caption}</p>
                    )}
                  </div>
                  {showTagFooters && <PhotoTagFooter photo={groupPhotos[0]} />}
                  {isAdmin && (
                    <ReorderButtons
                      photo={groupPhotos[0]}
                      onReorder={reorder}
                    />
                  )}
                </div>
              ) : groupPhotos.length === 2 ? (
                /* Two photos */
                <div className="grid grid-cols-2 gap-4">
                  {groupPhotos.map((photo, idx) => (
                    <div
                      key={photo.id}
                      className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-[#eeeeee] group cursor-pointer"
                      onClick={() => openLightbox(groupPhotos, idx)}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.url}
                        alt={photo.caption ?? 'Foto del club'}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                      />
                      {showTagFooters && <PhotoTagFooter photo={photo} />}
                      {isAdmin && (
                        <ReorderButtons photo={photo} onReorder={reorder} />
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                /* Bento grid for 3+ photos */
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {groupPhotos.slice(0, 1).map((photo) => (
                    <div
                      key={photo.id}
                      className="md:col-span-2 md:row-span-2 aspect-square md:aspect-auto relative rounded-2xl overflow-hidden bg-[#eeeeee] group cursor-pointer"
                      onClick={() => openLightbox(groupPhotos, 0)}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.url}
                        alt={photo.caption ?? 'Foto del club'}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-5">
                        <span className="text-[#87faaa] text-xs font-black uppercase tracking-widest" style={{ fontFamily: HL }}>
                          Mi Club
                        </span>
                      </div>
                      {showTagFooters && <PhotoTagFooter photo={photo} />}
                      {isAdmin && (
                        <ReorderButtons photo={photo} onReorder={reorder} />
                      )}
                    </div>
                  ))}
                  {groupPhotos.slice(1).map((photo, idx) => (
                    <div
                      key={photo.id}
                      className="relative aspect-square rounded-2xl overflow-hidden bg-[#eeeeee] group cursor-pointer"
                      onClick={() => openLightbox(groupPhotos, idx + 1)}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.url}
                        alt={photo.caption ?? 'Foto del club'}
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                      />
                      {showTagFooters && <PhotoTagFooter photo={photo} />}
                      {isAdmin && (
                        <ReorderButtons photo={photo} onReorder={reorder} />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })
      ) : (
        /* Empty state */
        <div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6 opacity-30 pointer-events-none select-none">
            <div className="md:col-span-2 aspect-square rounded-2xl bg-[#eeeeee]" />
            <div className="aspect-square rounded-2xl bg-[#e2e2e2]" />
            <div className="aspect-square rounded-2xl bg-[#e8e8e8]" />
            <div className="aspect-[4/3] rounded-2xl bg-[#e2e2e2]" />
            <div className="aspect-[4/3] rounded-2xl bg-[#eeeeee]" />
            <div className="md:col-span-2 bg-[#006a37] rounded-2xl" />
          </div>
          <div className="text-center py-12 bg-white rounded-2xl shadow-sm">
            <div className="w-14 h-14 bg-[#eeeeee] rounded-full flex items-center justify-center mx-auto mb-4">
              <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#5f5e5e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>
            </div>
            <p className="font-black text-[#1a1c1c] mb-1" style={{ fontFamily: HL }}>Sin fotos aún</p>
            <p className="text-sm text-[#5f5e5e]">Mandá fotos por WhatsApp y aparecerán acá automáticamente</p>
          </div>
        </div>
      )}

      {/* Lightbox */}
      {lightbox && (
        <Lightbox
          photos={lightbox.photos}
          index={lightbox.index}
          onClose={() => setLightbox(null)}
          onNavigate={(index) => setLightbox({ ...lightbox, index })}
        />
      )}
    </div>
  )
}

// ── Reorder buttons sub-component ─────────────────────────────────────────────

function ReorderButtons({
  photo,
  onReorder,
}: {
  photo: Photo
  onReorder: (id: string, order: number, dir: 'up' | 'down') => void
}) {
  return (
    <div className="absolute top-2 left-2 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-10">
      <button
        onClick={(e) => { e.stopPropagation(); onReorder(photo.id, photo.sort_order, 'up') }}
        className="bg-black/60 hover:bg-black/80 text-white rounded-full w-7 h-7 flex items-center justify-center text-sm font-black transition-colors"
        title="Mover arriba"
      >
        ↑
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); onReorder(photo.id, photo.sort_order, 'down') }}
        className="bg-black/60 hover:bg-black/80 text-white rounded-full w-7 h-7 flex items-center justify-center text-sm font-black transition-colors"
        title="Mover abajo"
      >
        ↓
      </button>
    </div>
  )
}

// ── Lightbox sub-component ─────────────────────────────────────────────────────

function Lightbox({
  photos,
  index,
  onClose,
  onNavigate,
}: {
  photos: Photo[]
  index: number
  onClose: () => void
  onNavigate: (index: number) => void
}) {
  const photo = photos[index]
  const hasPrev = index > 0
  const hasNext = index < photos.length - 1

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center"
      onClick={onClose}
    >
      <div
        className="relative max-w-[90vw] max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute -top-10 right-0 text-white text-3xl font-black w-10 h-10 flex items-center justify-center hover:text-[#87faaa] transition-colors z-10"
          style={{ fontFamily: HL }}
          aria-label="Cerrar"
        >
          ×
        </button>

        {/* Photo */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.url}
          alt={photo.caption ?? 'Foto del club'}
          className="max-w-[90vw] max-h-[90vh] object-contain rounded-lg"
        />

        {/* Caption */}
        {(photo.caption || getTaggedPlayers(photo).length > 0) && (
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent rounded-b-lg px-5 py-4">
            {getTaggedPlayers(photo).length > 0 && (
              <p className="text-[#87faaa] text-xs font-black uppercase tracking-wider mb-1" style={{ fontFamily: HL }}>
                {getTaggedPlayers(photo).map(player => player.nickname || player.name).join(' · ')}
              </p>
            )}
            {photo.caption && (
              <p className="text-white text-sm font-bold" style={{ fontFamily: HL }}>{photo.caption}</p>
            )}
          </div>
        )}

        {/* Prev arrow */}
        {hasPrev && (
          <button
            onClick={() => onNavigate(index - 1)}
            className="absolute left-3 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/80 text-white rounded-full w-10 h-10 flex items-center justify-center text-xl font-black transition-colors"
            aria-label="Anterior"
          >
            ‹
          </button>
        )}

        {/* Next arrow */}
        {hasNext && (
          <button
            onClick={() => onNavigate(index + 1)}
            className="absolute right-3 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/80 text-white rounded-full w-10 h-10 flex items-center justify-center text-xl font-black transition-colors"
            aria-label="Siguiente"
          >
            ›
          </button>
        )}
      </div>

      {/* Counter */}
      <div
        className="absolute bottom-5 left-1/2 -translate-x-1/2 text-white/70 text-sm font-black tracking-widest"
        style={{ fontFamily: HL }}
      >
        {index + 1}/{photos.length}
      </div>
    </div>
  )
}
