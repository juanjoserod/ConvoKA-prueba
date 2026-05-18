'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { useSearchParams } from 'next/navigation'
import { ImagePlus, Link2, Trash2, X, Upload, CheckCircle2, AlertCircle, Download, ScanSearch, Tag } from 'lucide-react'

const HL = "Space Grotesk, sans-serif"
const input = 'w-full bg-[#f3f3f3] border border-[#eeeeee] rounded-lg px-3 py-2.5 text-[#1a1c1c] text-sm placeholder-[#9e9e9e] focus:outline-none focus:border-[#006a37] transition-colors'

type Match = { id: string; opponent: string; date: string }
type Photo = {
  id: string
  url: string
  caption: string | null
  category: string
  sort_order: number
  match?: { id: string; opponent: string; date: string } | null
  photo_players?: {
    detected_dorsal: number | null
    profiles: { id: string; name: string; nickname: string | null; photo_url: string | null } | null
  }[]
}
type Player = { id: string; name: string; nickname: string | null }
type TagModal = { photoId: string; photoUrl: string; tagged: string[] } // tagged = set of player_ids already in this photo
type UploadMode = 'file' | 'url' | 'ligapro'
type PhotoGroup = {
  key: string
  label: string
  secondaryLabel: string
  count: number
  deleteUrl: string
}

const CATEGORIES = [
  { value: 'partido',       label: 'Partido' },
  { value: 'entrenamiento', label: 'Entrenamiento' },
  { value: 'evento',        label: 'Evento' },
  { value: 'institucional', label: 'Institucional' },
]

function sortPhotosByEventDate(photos: Photo[]) {
  return [...photos].sort((a, b) => {
    const aDate = a.match?.date ? new Date(`${a.match.date}T12:00:00`).getTime() : 0
    const bDate = b.match?.date ? new Date(`${b.match.date}T12:00:00`).getTime() : 0
    if (bDate !== aDate) return bDate - aDate
    return (a.sort_order ?? 0) - (b.sort_order ?? 0)
  })
}

function buildPhotoGroups(photos: Photo[]): PhotoGroup[] {
  const grouped = new Map<string, PhotoGroup>()

  photos.forEach((photo) => {
    if (photo.match?.id) {
      const dateLabel = new Date(`${photo.match.date}T12:00:00`).toLocaleDateString('es-UY', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
      const key = `match:${photo.match.id}`
      const current = grouped.get(key)

      grouped.set(key, {
        key,
        label: `vs ${photo.match.opponent}`,
        secondaryLabel: `${dateLabel} · ${photo.category}`,
        count: (current?.count ?? 0) + 1,
        deleteUrl: `/api/photos?match_id=${photo.match.id}`,
      })
      return
    }

    const key = `category:${photo.category}`
    const current = grouped.get(key)
    const categoryLabel = CATEGORIES.find((item) => item.value === photo.category)?.label ?? photo.category
    grouped.set(key, {
      key,
      label: `${categoryLabel} sin partido`,
      secondaryLabel: 'Fotos sueltas o evento general',
      count: (current?.count ?? 0) + 1,
      deleteUrl: `/api/photos?category=${photo.category}&without_match=true`,
    })
  })

  return [...grouped.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

function getTaggedPlayers(photo: Photo) {
  return (photo.photo_players ?? [])
    .map(tag => tag.profiles)
    .filter((player): player is NonNullable<typeof player> => Boolean(player))
}

export default function AdminGaleriaPage() {
  const searchParams = useSearchParams()
  const fileRef = useRef<HTMLInputElement>(null)
  const [mode, setMode]               = useState<UploadMode>('file')
  const [files, setFiles]             = useState<File[]>([])
  const [previews, setPreviews]       = useState<string[]>([])
  const [driveUrl, setDriveUrl]       = useState('')
  const [ligaProUrl, setLigaProUrl]   = useState('')
  const [caption, setCaption]         = useState('')
  const [category, setCategory]       = useState('partido')
  const [matchId, setMatchId]         = useState('')
  const [matches, setMatches]         = useState<Match[]>([])
  const [photos, setPhotos]           = useState<Photo[]>([])
  const [uploading, setUploading]     = useState(false)
  const [importProgress, setImportProgress] = useState<{ imported: number; total: number } | null>(null)
  const [msg, setMsg]                 = useState<{ type: 'ok' | 'error'; text: string } | null>(null)
  const [detecting, setDetecting]       = useState(false)
  const [detectingFaces, setDetectingFaces] = useState(false)
  const [detectMsg, setDetectMsg]       = useState<{ type: 'ok' | 'error'; text: string } | null>(null)
  const [tagModal, setTagModal]        = useState<TagModal | null>(null)
  const [allPlayers, setAllPlayers]   = useState<Player[]>([])
  const [tagLoading, setTagLoading]   = useState(false)
  const [tagSearch, setTagSearch]     = useState('')
  const [openedPhotoParam, setOpenedPhotoParam] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    const [photosRes, matchesRes, playersRes] = await Promise.all([
      fetch('/api/photos?limit=0'),
      fetch('/api/matches').catch(() => null),
      fetch('/api/players').catch(() => null),
    ])
    if (photosRes.ok) {
      const d = await photosRes.json()
      setPhotos(sortPhotosByEventDate(d.photos ?? []))
    }
    if (matchesRes?.ok) {
      const d = await matchesRes.json()
      const sorted = (d as Match[]).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30)
      setMatches(sorted)
    }
    if (playersRes?.ok) {
      const d = await playersRes.json()
      setAllPlayers((d as Player[]).sort((a, b) => a.name.localeCompare(b.name)))
    }
  }, [])

  useEffect(() => { loadData() }, [loadData])

  useEffect(() => {
    const photoId = searchParams.get('photo')
    if (!photoId || openedPhotoParam === photoId || photos.length === 0) return
    const photo = photos.find(item => item.id === photoId)
    if (!photo) return
    setOpenedPhotoParam(photoId)
    openTagModal(photo)
  }, [openedPhotoParam, photos, searchParams])

  function handleFiles(selected: FileList | null) {
    if (!selected) return
    const valid = Array.from(selected).filter(f =>
      ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(f.type) && f.size <= 15 * 1024 * 1024
    )
    setFiles(valid)
    setPreviews(valid.map(f => URL.createObjectURL(f)))
  }

  function removeFile(i: number) {
    setFiles(prev => prev.filter((_, idx) => idx !== i))
    setPreviews(prev => {
      URL.revokeObjectURL(prev[i])
      return prev.filter((_, idx) => idx !== i)
    })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setMsg(null)
    setUploading(true)

    try {
      // ── Liga Pro import ────────────────────────────────────────────────
      if (mode === 'ligapro') {
        if (!ligaProUrl.trim()) {
          setMsg({ type: 'error', text: 'Ingresá la URL del álbum de Liga Pro' })
          setUploading(false)
          return
        }
        setImportProgress({ imported: 0, total: 0 })

        const res = await fetch('/api/photos/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url:      ligaProUrl.trim(),
            match_id: matchId || null,
            category,
          }),
        })
        const data = await res.json()
        setImportProgress(null)

        if (!res.ok) {
          setMsg({ type: 'error', text: data.error ?? 'Error al importar' })
        } else {
          const errNote  = data.errors > 0 ? `, ${data.errors} con error` : ''
          const gameNote = data.match_info ? ` · ${data.match_info}` : ''
          setMsg({ type: 'ok', text: `✅ ${data.imported} de ${data.total} fotos importadas${gameNote}${errNote}` })
          setLigaProUrl('')
          setMatchId('')
          loadData()
        }
        setUploading(false)
        return
      }

      // ── File upload ────────────────────────────────────────────────────
      if (mode === 'file') {
        if (!files.length) { setMsg({ type: 'error', text: 'Seleccioná al menos una foto' }); setUploading(false); return }

        let successCount = 0
        const errors: string[] = []
        for (const file of files) {
          const fd = new FormData()
          fd.append('file', file)
          if (caption) fd.append('caption', caption)
          fd.append('category', category)
          if (matchId) fd.append('match_id', matchId)

          const res = await fetch('/api/photos', { method: 'POST', body: fd })
          if (res.ok) successCount++
          else { const d = await res.json(); errors.push(d.error ?? 'Error') }
        }

        if (errors.length) {
          setMsg({ type: 'error', text: `${successCount} subidas, ${errors.length} con error: ${errors[0]}` })
        } else {
          setMsg({ type: 'ok', text: `✅ ${successCount} foto${successCount !== 1 ? 's' : ''} subida${successCount !== 1 ? 's' : ''} correctamente` })
          setFiles([]); setPreviews([]); setCaption(''); setMatchId('')
          if (fileRef.current) fileRef.current.value = ''
        }
      }

      // ── Drive URL ──────────────────────────────────────────────────────
      if (mode === 'url') {
        if (!driveUrl.trim()) { setMsg({ type: 'error', text: 'Ingresá la URL de Google Drive' }); setUploading(false); return }

        const res = await fetch('/api/photos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: driveUrl.trim(), caption: caption || null, category, match_id: matchId || null }),
        })
        const data = await res.json()
        if (!res.ok) { setMsg({ type: 'error', text: data.error ?? 'Error al guardar' }) }
        else {
          setMsg({ type: 'ok', text: '✅ Enlace de Drive guardado en la galería' })
          setDriveUrl(''); setCaption(''); setMatchId('')
        }
      }

      loadData()
    } catch {
      setMsg({ type: 'error', text: 'Error de conexión' })
    } finally {
      setUploading(false)
    }
  }

  async function deletePhoto(id: string) {
    if (!confirm('¿Eliminar esta foto?')) return
    const res = await fetch(`/api/photos/${id}`, { method: 'DELETE' })
    if (res.ok) loadData()
    else setMsg({ type: 'error', text: 'No se pudo eliminar la foto' })
  }

  async function deletePhotoGroup(group: PhotoGroup) {
    if (!confirm(`¿Eliminar la carpeta completa "${group.label}"? Se borrarán ${group.count} foto(s).`)) return

    setMsg(null)
    const res = await fetch(group.deleteUrl, { method: 'DELETE' })
    const data = await res.json().catch(() => null)

    if (res.ok) {
      setMsg({ type: 'ok', text: `✅ Se eliminaron ${data?.deleted ?? group.count} fotos de ${group.label}` })
      loadData()
      return
    }

    setMsg({ type: 'error', text: data?.error ?? 'No se pudo eliminar la carpeta de fotos' })
  }

  async function reorderPhoto(id: string, currentOrder: number, direction: 'up' | 'down') {
    const newOrder = direction === 'up' ? currentOrder - 1 : currentOrder + 1
    const res = await fetch(`/api/photos/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sort_order: newOrder }),
    })
    if (res.ok) loadData()
    else setMsg({ type: 'error', text: 'No se pudo reordenar la foto' })
  }

  async function openTagModal(photo: Photo) {
    setTagSearch('')
    setTagLoading(true)
    setTagModal({ photoId: photo.id, photoUrl: photo.url, tagged: [] })
    const res = await fetch(`/api/photos/${photo.id}/tag`)
    if (res.ok) {
      const data = await res.json() as Array<{ player_id: string }>
      setTagModal({ photoId: photo.id, photoUrl: photo.url, tagged: data.map(d => d.player_id) })
    }
    setTagLoading(false)
  }

  async function toggleTag(playerId: string) {
    if (!tagModal) return
    const isTagged = tagModal.tagged.includes(playerId)
    const method = isTagged ? 'DELETE' : 'POST'
    const url = isTagged
      ? `/api/photos/${tagModal.photoId}/tag?player_id=${playerId}`
      : `/api/photos/${tagModal.photoId}/tag`
    const res = await fetch(url, {
      method,
      ...(isTagged ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ player_id: playerId }) }),
    })
    if (res.ok) {
      setTagModal(prev => prev ? {
        ...prev,
        tagged: isTagged ? prev.tagged.filter(id => id !== playerId) : [...prev.tagged, playerId],
      } : prev)
      loadData()
    }
  }

  async function handleDetectPlayers() {
    // Jersey detection via Claude Vision API
    const unprocessedCount = photos.length
    if (unprocessedCount === 0) {
      setDetectMsg({ type: 'error', text: 'No hay fotos en la galería para procesar' })
      return
    }

    const confirmed = confirm(
      `Reconocimiento por DORSAL (IA Claude Vision).\n\nSe analizarán hasta ${unprocessedCount} foto${unprocessedCount !== 1 ? 's' : ''} buscando números de camiseta del club.\n\nEste proceso puede tardar varios minutos. ¿Continuar?`
    )
    if (!confirmed) return

    setDetecting(true)
    setDetectMsg(null)

    try {
      const res = await fetch('/api/photos/detect-players', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true }),
      })
      const data = await res.json()

      if (!res.ok) {
        setDetectMsg({ type: 'error', text: data.error ?? 'Error al detectar jugadores' })
      } else {
        setDetectMsg({
          type: 'ok',
          text: `Dorsales detectados: ${data.processed} foto${data.processed !== 1 ? 's' : ''} procesada${data.processed !== 1 ? 's' : ''}, ${data.associations_found} asociacion${data.associations_found !== 1 ? 'es' : ''} encontrada${data.associations_found !== 1 ? 's' : ''}`,
        })
      }
    } catch {
      setDetectMsg({ type: 'error', text: 'Error de conexión al procesar fotos' })
    } finally {
      setDetecting(false)
    }
  }

  async function handleDetectFaces() {
    // Face detection via Python script (detect_faces.py)
    if (photos.length === 0) {
      setDetectMsg({ type: 'error', text: 'No hay fotos en la galería para procesar' })
      return
    }

    const confirmed = confirm(
      `Reconocimiento por CARA (Python · face_recognition).\n\nEl script compara los rostros de las fotos con las fotos de perfil de cada jugador.\n\nRequiere tener instalado: pip install face_recognition\n\nEste proceso puede tardar varios minutos. ¿Continuar?`
    )
    if (!confirmed) return

    setDetectingFaces(true)
    setDetectMsg(null)

    try {
      const res = await fetch('/api/photos/detect-faces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: false }), // --unprocessed by default
      })
      const data = await res.json()

      if (!res.ok) {
        setDetectMsg({ type: 'error', text: data.error ?? 'Error al reconocer caras' })
      } else {
        setDetectMsg({
          type: 'ok',
          text: `Caras reconocidas: ${data.photos_processed} foto${data.photos_processed !== 1 ? 's' : ''} procesada${data.photos_processed !== 1 ? 's' : ''}, ${data.associations_saved} asociacion${data.associations_saved !== 1 ? 'es' : ''} guardada${data.associations_saved !== 1 ? 's' : ''}`,
        })
        loadData()
      }
    } catch {
      setDetectMsg({ type: 'error', text: 'Error de conexión al procesar fotos' })
    } finally {
      setDetectingFaces(false)
    }
  }

  const modeButtons: { key: UploadMode; label: string; icon: React.ReactNode }[] = [
    { key: 'file',     label: 'Subir archivos', icon: <Upload size={15} /> },
    { key: 'url',      label: 'Google Drive',   icon: <Link2 size={15} /> },
    { key: 'ligapro',  label: 'Liga Pro',        icon: <Download size={15} /> },
  ]
  const photoGroups = buildPhotoGroups(photos)

  return (
    <div className="space-y-8 pb-10">

      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <span className="w-8 h-1 bg-[#006a37] rounded-full block" />
          <span className="text-xs font-black uppercase tracking-[0.2em] text-[#006a37]" style={{ fontFamily: HL }}>Admin</span>
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>Gestión de Galería</h1>
            <p className="text-sm text-[#5f5e5e] mt-1">Subí fotos, pegá un link de Drive o importá directo desde Liga Pro.</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDetectPlayers}
              disabled={detecting || detectingFaces}
              title="Detecta dorsales en camisetas usando Claude Vision (IA)"
              className="flex items-center gap-2 bg-[#1a1c1c] hover:bg-[#2d2f2f] disabled:bg-[#eeeeee] disabled:text-[#9e9e9e] text-white font-black px-4 py-2.5 rounded-xl transition-colors text-sm"
              style={{ fontFamily: HL }}
            >
              {detecting
                ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />Detectando...</>
                : <><ScanSearch size={15} />Reconocer dorsales (IA)</>
              }
            </button>
            <button
              type="button"
              onClick={handleDetectFaces}
              disabled={detecting || detectingFaces}
              title="Reconoce jugadores por cara usando detect_faces.py (Python · face_recognition)"
              className="flex items-center gap-2 bg-[#004d8a] hover:bg-[#005fa3] disabled:bg-[#eeeeee] disabled:text-[#9e9e9e] text-white font-black px-4 py-2.5 rounded-xl transition-colors text-sm"
              style={{ fontFamily: HL }}
            >
              {detectingFaces
                ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />Reconociendo...</>
                : <><ScanSearch size={15} />Reconocer caras (Python)</>
              }
            </button>
          </div>
        </div>

        {/* Detection result message */}
        {detectMsg && (
          <div className={`flex items-start gap-2 px-4 py-3 rounded-xl text-sm mt-3 ${
            detectMsg.type === 'ok' ? 'bg-[#e6f4ec] text-[#006a37]' : 'bg-[#ffdad6] text-[#ba1a1a]'
          }`}>
            {detectMsg.type === 'ok'
              ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
              : <AlertCircle size={16} className="mt-0.5 shrink-0" />}
            <span>{detectMsg.text}</span>
          </div>
        )}
      </div>

      {/* Upload form */}
      <div className="bg-white rounded-2xl shadow-sm p-6 space-y-5">
        <h2 className="font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>Agregar fotos</h2>

        {/* Mode toggle */}
        <div className="flex flex-wrap gap-2">
          {modeButtons.map(({ key, label, icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => { setMode(key); setMsg(null) }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-black transition-all ${
                mode === key ? 'bg-[#006a37] text-white' : 'bg-[#f3f3f3] text-[#5f5e5e] hover:bg-[#eeeeee]'
              }`}
              style={{ fontFamily: HL }}
            >
              {icon} {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">

          {/* ── Liga Pro import ── */}
          {mode === 'ligapro' && (
            <div className="space-y-3">
              <div className="bg-[#f0faf4] border border-[#87faaa]/60 rounded-xl p-4">
                <p className="text-sm font-black text-[#006a37] mb-1" style={{ fontFamily: HL }}>
                  📸 Importar desde Liga Pro
                </p>
                <p className="text-xs text-[#5f5e5e]">
                  Pegá la URL del álbum de fotos de Liga Pro (ej: <span className="font-mono">ligapro.uy/galeria/album/26729</span>).
                  Todas las fotos se descargan y guardan automáticamente.
                </p>
              </div>
              <div>
                <label className="block text-xs font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>
                  URL del álbum de Liga Pro *
                </label>
                <input
                  type="url"
                  value={ligaProUrl}
                  onChange={e => setLigaProUrl(e.target.value)}
                  className={input}
                  placeholder="https://www.ligapro.uy/galeria/album/12345"
                  required
                />
              </div>

              {/* Progress indicator */}
              {importProgress !== null && (
                <div className="flex items-center gap-3 bg-[#f3f3f3] rounded-xl px-4 py-3">
                  <div className="w-4 h-4 rounded-full border-2 border-[#006a37] border-t-transparent animate-spin" />
                  <span className="text-sm text-[#5f5e5e]">Descargando e importando fotos...</span>
                </div>
              )}
            </div>
          )}

          {/* ── File upload ── */}
          {mode === 'file' && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={e => handleFiles(e.target.files)}
              />
              {files.length === 0 ? (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-full flex flex-col items-center justify-center gap-3 border-2 border-dashed border-[#eeeeee] rounded-xl py-10 text-[#5f5e5e] hover:border-[#006a37] hover:text-[#006a37] transition-colors"
                >
                  <ImagePlus size={28} strokeWidth={1.5} />
                  <div className="text-center">
                    <p className="text-sm font-black" style={{ fontFamily: HL }}>Clic para seleccionar fotos</p>
                    <p className="text-xs opacity-60 mt-0.5">JPG, PNG o WEBP · Máx. 15 MB por foto · Múltiple selección</p>
                  </div>
                </button>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {previews.map((src, i) => (
                      <div key={i} className="relative aspect-square rounded-xl overflow-hidden bg-[#eeeeee] group">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt="" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => removeFile(i)}
                          className="absolute top-1 right-1 bg-[#1a1c1c]/70 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="aspect-square rounded-xl border-2 border-dashed border-[#eeeeee] flex items-center justify-center text-[#9e9e9e] hover:border-[#006a37] hover:text-[#006a37] transition-colors"
                    >
                      <ImagePlus size={20} />
                    </button>
                  </div>
                  <p className="text-xs text-[#5f5e5e]">{files.length} foto{files.length !== 1 ? 's' : ''} seleccionada{files.length !== 1 ? 's' : ''}</p>
                </div>
              )}
            </>
          )}

          {/* ── Drive URL ── */}
          {mode === 'url' && (
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>
                URL de Google Drive *
              </label>
              <input
                type="url"
                value={driveUrl}
                onChange={e => setDriveUrl(e.target.value)}
                className={input}
                placeholder="https://drive.google.com/..."
              />
              <p className="text-[11px] text-[#9e9e9e] mt-1">Pegá el enlace de la carpeta o foto compartida de Google Drive.</p>
            </div>
          )}

          {/* Shared fields: category + match */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>
                Categoría
              </label>
              <select value={category} onChange={e => setCategory(e.target.value)} className={input}>
                {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>
                Partido (opcional)
              </label>
              <select value={matchId} onChange={e => setMatchId(e.target.value)} className={input}>
                <option value="">Sin partido</option>
                {matches.map(m => (
                  <option key={m.id} value={m.id}>
                    vs {m.opponent} · {new Date(m.date + 'T12:00:00').toLocaleDateString('es-UY', { day: 'numeric', month: 'short' })}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Caption — not shown for ligapro (no per-photo caption) */}
          {mode !== 'ligapro' && (
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>
                Descripción (opcional)
              </label>
              <input
                type="text"
                value={caption}
                onChange={e => setCaption(e.target.value)}
                maxLength={300}
                className={input}
                placeholder="Ej: Celebración del gol de apertura"
              />
            </div>
          )}

          {/* Message */}
          {msg && (
            <div className={`flex items-start gap-2 px-4 py-3 rounded-xl text-sm ${
              msg.type === 'ok' ? 'bg-[#e6f4ec] text-[#006a37]' : 'bg-[#ffdad6] text-[#ba1a1a]'
            }`}>
              {msg.type === 'ok'
                ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                : <AlertCircle size={16} className="mt-0.5 shrink-0" />}
              <span>{msg.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={uploading}
            className="w-full flex items-center justify-center gap-2 bg-[#006a37] hover:bg-[#008647] disabled:bg-[#eeeeee] disabled:text-[#9e9e9e] text-white font-black py-3 rounded-xl transition-colors text-sm"
            style={{ fontFamily: HL }}
          >
            {uploading
              ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />Procesando...</>
              : mode === 'ligapro'
                ? <><Download size={16} />Importar fotos de Liga Pro</>
                : mode === 'file'
                  ? <><Upload size={16} />Subir {files.length > 0 ? `${files.length} foto${files.length !== 1 ? 's' : ''}` : 'fotos'}</>
                  : <><Link2 size={16} />Guardar enlace</>
            }
          </button>
        </form>
      </div>

      {/* Telegram tip */}
      <div className="bg-[#e8f5ff] rounded-2xl p-5 flex gap-4 items-start">
        <div className="text-2xl">✈️</div>
        <div>
          <p className="font-black text-[#1a1c1c] text-sm mb-1" style={{ fontFamily: HL }}>También podés subir fotos por Telegram</p>
          <p className="text-xs text-[#5f5e5e]">
            Enviá una foto directamente al bot de Telegram y se guardará automáticamente en la galería,
            asociada al último partido pendiente.
          </p>
        </div>
      </div>

      {/* Bulk delete groups */}
      <div className="bg-white rounded-2xl shadow-sm p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>Eliminar carpeta completa</h2>
            <p className="text-sm text-[#5f5e5e] mt-1">Borrá de una vez todas las fotos de un partido o de una categoría sin partido.</p>
          </div>
          <div className="px-3 py-1.5 rounded-full bg-[#fff1ef] text-[#93000a] text-[10px] font-black uppercase tracking-wider" style={{ fontFamily: HL }}>
            Acción irreversible
          </div>
        </div>

        {photoGroups.length === 0 ? (
          <div className="rounded-xl bg-[#f8f8f8] border border-[#eeeeee] px-4 py-5 text-sm text-[#5f5e5e]">
            Todavía no hay carpetas de fotos para eliminar.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {photoGroups.map((group) => (
              <div key={group.key} className="rounded-xl border border-[#eeeeee] bg-[#fafafa] px-4 py-4 flex items-center justify-between gap-4">
                <div>
                  <p className="font-black text-sm text-[#1a1c1c]" style={{ fontFamily: HL }}>{group.label}</p>
                  <p className="text-xs text-[#5f5e5e] mt-1">{group.secondaryLabel}</p>
                  <p className="text-[11px] text-[#9e9e9e] mt-1">{group.count} foto{group.count !== 1 ? 's' : ''}</p>
                </div>
                <button
                  type="button"
                  onClick={() => deletePhotoGroup(group)}
                  className="shrink-0 inline-flex items-center gap-2 bg-[#ffdad6] hover:bg-[#ffc9c4] text-[#93000a] font-black text-xs uppercase tracking-wider px-4 py-2 rounded-xl transition-colors"
                  style={{ fontFamily: HL }}
                >
                  <Trash2 size={14} />
                  Eliminar
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Photo grid */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
            Fotos en la galería
            <span className="text-[#5f5e5e] font-bold text-sm ml-2">({photos.length})</span>
          </h2>
        </div>

        {photos.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-2xl shadow-sm">
            <div className="w-14 h-14 bg-[#eeeeee] rounded-full flex items-center justify-center mx-auto mb-4">
              <ImagePlus size={24} strokeWidth={1.5} className="text-[#9e9e9e]" />
            </div>
            <p className="font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>Sin fotos aún</p>
            <p className="text-sm text-[#5f5e5e] mt-1">Importá desde Liga Pro, subí archivos o usá Telegram</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {photos.map(photo => (
              <div key={photo.id} className="group relative aspect-square rounded-xl overflow-hidden bg-[#eeeeee]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.url}
                  alt={photo.caption ?? 'Foto'}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className={`absolute inset-x-0 bottom-0 px-2 py-1.5 text-[9px] font-black tracking-wide z-10 ${
                  getTaggedPlayers(photo).length > 0
                    ? 'bg-[#006a37]/95 text-white'
                    : 'bg-black/45 text-white/75'
                }`}>
                  {getTaggedPlayers(photo).length > 0
                    ? getTaggedPlayers(photo).map(player => player.nickname || player.name).join(', ')
                    : 'Sin etiquetas'}
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col justify-between p-3">
                  <div className="flex items-start justify-between gap-1">
                    {/* Reorder buttons */}
                    <div className="flex flex-col gap-1">
                      <button
                        onClick={() => reorderPhoto(photo.id, photo.sort_order, 'up')}
                        className="bg-black/60 hover:bg-black/80 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-black transition-colors"
                        title="Mover arriba"
                      >
                        ↑
                      </button>
                      <button
                        onClick={() => reorderPhoto(photo.id, photo.sort_order, 'down')}
                        className="bg-black/60 hover:bg-black/80 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs font-black transition-colors"
                        title="Mover abajo"
                      >
                        ↓
                      </button>
                    </div>
                    <div className="flex flex-col gap-1">
                      <button
                        onClick={() => openTagModal(photo)}
                        className="bg-[#006a37]/80 hover:bg-[#006a37] text-white rounded-full p-1.5 transition-colors"
                        title="Etiquetar jugadores"
                      >
                        <Tag size={13} />
                      </button>
                      <button
                        onClick={() => deletePhoto(photo.id)}
                        className="bg-[#ba1a1a] text-white rounded-full p-1.5 hover:bg-[#d32f2f] transition-colors"
                        title="Eliminar"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openTagModal(photo)}
                    className="self-start inline-flex items-center gap-1.5 bg-white text-[#1a1c1c] hover:bg-[#87faaa] font-black text-[10px] uppercase tracking-wider px-3 py-1.5 rounded-full transition-colors shadow-sm"
                    style={{ fontFamily: HL }}
                  >
                    <Tag size={12} />
                    Etiquetar
                  </button>
                  <div>
                    {photo.caption && (
                      <p className="text-white text-[11px] font-bold leading-tight line-clamp-2">{photo.caption}</p>
                    )}
                    {photo.match && (
                      <p className="text-[#87faaa] text-[10px] font-black uppercase tracking-wide mt-0.5">
                        vs {photo.match.opponent}
                      </p>
                    )}
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <span className="bg-white/20 text-white text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full">
                        {photo.category}
                      </span>
                      <span className="bg-white/10 text-white/70 text-[9px] font-black px-2 py-0.5 rounded-full">
                        #{photo.sort_order}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Tag modal */}
      {tagModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setTagModal(null)}>
          <div className="bg-white rounded-2xl w-full max-w-3xl shadow-2xl grid md:grid-cols-[minmax(0,1fr)_340px] max-h-[85vh] overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="bg-[#101414] min-h-[260px] md:min-h-[520px] flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={tagModal.photoUrl}
                alt="Foto a etiquetar"
                className="max-h-[85vh] w-full h-full object-contain"
              />
            </div>
            <div className="flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#eeeeee]">
              <div>
                <p className="font-black text-[#1a1c1c] text-sm" style={{ fontFamily: HL }}>Etiquetar jugadores</p>
                <p className="text-xs text-[#5f5e5e]">Tocá para agregar o quitar</p>
              </div>
              <button type="button" onClick={() => setTagModal(null)} className="text-[#5f5e5e] hover:text-[#1a1c1c] transition-colors">
                <X size={20} />
              </button>
            </div>

            <div className="px-4 py-3 border-b border-[#eeeeee]">
              <input
                type="text"
                value={tagSearch}
                onChange={e => setTagSearch(e.target.value)}
                placeholder="Buscar jugador..."
                className="w-full bg-[#f3f3f3] rounded-lg px-3 py-2 text-sm text-[#1a1c1c] placeholder-[#9e9e9e] focus:outline-none focus:ring-2 focus:ring-[#006a37]"
                autoFocus
              />
            </div>

            <div className="overflow-y-auto flex-1 p-3">
              {tagLoading ? (
                <div className="flex items-center justify-center py-8 text-[#5f5e5e] text-sm gap-2">
                  <div className="w-4 h-4 rounded-full border-2 border-[#eeeeee] border-t-[#006a37] animate-spin" />
                  Cargando...
                </div>
              ) : allPlayers.length === 0 ? (
                <p className="text-[#5f5e5e] text-sm text-center py-8">No hay jugadores en el plantel.</p>
              ) : (
                <div className="space-y-1">
                  {allPlayers
                    .filter(p => {
                      if (!tagSearch) return true
                      const q = tagSearch.toLowerCase()
                      return p.name.toLowerCase().includes(q) || (p.nickname?.toLowerCase().includes(q) ?? false)
                    })
                    .map(player => {
                      const isTagged = tagModal.tagged.includes(player.id)
                      return (
                        <button
                          key={player.id}
                          type="button"
                          onClick={() => toggleTag(player.id)}
                          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left transition-colors ${
                            isTagged
                              ? 'bg-[#e6f4ec] border border-[#006a37]/30'
                              : 'hover:bg-[#f3f3f3] border border-transparent'
                          }`}
                        >
                          <div>
                            <p className="text-sm font-bold text-[#1a1c1c]" style={{ fontFamily: HL }}>{player.name}</p>
                            {player.nickname && (
                              <p className="text-xs text-[#5f5e5e]">&quot;{player.nickname}&quot;</p>
                            )}
                          </div>
                          {isTagged && (
                            <span className="text-[10px] font-black text-[#006a37] bg-[#87faaa] px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0" style={{ fontFamily: HL }}>
                              En foto
                            </span>
                          )}
                        </button>
                      )
                    })}
                </div>
              )}
            </div>

            {tagModal.tagged.length > 0 && (
              <div className="px-5 py-3 border-t border-[#eeeeee] bg-[#f8faf8]">
                <p className="text-xs text-[#006a37] font-bold" style={{ fontFamily: HL }}>
                  {tagModal.tagged.length} jugador{tagModal.tagged.length !== 1 ? 'es' : ''} etiquetado{tagModal.tagged.length !== 1 ? 's' : ''}
                </p>
              </div>
            )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
