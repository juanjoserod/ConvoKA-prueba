'use client'

import { useState, useEffect, useRef, useMemo } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { ChevronLeft, Save, Camera, Images, X, Copy, Send, CheckCircle2, Trash2 } from 'lucide-react'
import Link from 'next/link'

const positions = ['Arquero', 'Defensa', 'Mediocampista', 'Delantero']
const sizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
const feet = ['derecho', 'izquierdo', 'ambidiestro']
const mutualistas = ['CASMU', 'SEMM', 'BLUE CROSS', 'MÉDICA URUGUAYA', 'COSEM', 'SUMMUM', 'CAJAMEP', 'Española', 'Otra']
const input = 'w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-white text-sm placeholder-gray-600 focus:outline-none focus:border-green-500 transition-colors'

export default function EditarJugadorPage() {
  const router = useRouter()
  const { id } = useParams<{ id: string }>()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [error, setError] = useState('')
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [showGalleryPicker, setShowGalleryPicker] = useState(false)
  const [galleryPhotos, setGalleryPhotos] = useState<{ id: string; url: string; caption: string | null }[]>([])
  const [loadingGallery, setLoadingGallery] = useState(false)
  const [settingGalleryPhoto, setSettingGalleryPhoto] = useState(false)
  const [accessLoading, setAccessLoading] = useState(false)
  const [accessInfo, setAccessInfo] = useState<{ email: string | null; last_sign_in_at: string | null; created_at: string | null } | null>(null)
  const [accessLink, setAccessLink] = useState<string | null>(null)
  const [sendingInvite, setSendingInvite] = useState(false)
  const [copiedInvite, setCopiedInvite] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')
  const [deleting, setDeleting] = useState(false)
  const initialSnapshotRef = useRef<string>('')
  const [form, setForm] = useState({
    name: '', nickname: '', position: '', dorsal: '',
    birth_date: '', height_cm: '', weight_kg: '',
    mutualista: '', mutualista_custom: '', phone: '',
    emergency_contact: '', emergency_phone: '',
    jersey_size: '', dominant_foot: '', notes: '',
    fichaje_pago: 'false',
  })

  useEffect(() => {
    async function load() {
      setLoading(true)
      setAccessLoading(true)
      const [{ data }, accessRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', id).single(),
        fetch(`/api/players/${id}/access`).catch(() => null),
      ])

      if (data) {
        const nextPhotoUrl = data.photo_url ?? null
        setPhotoUrl(nextPhotoUrl)
        const knownMutualistas = ['CASMU', 'SEMM', 'BLUE CROSS', 'MÉDICA URUGUAYA', 'COSEM', 'SUMMUM', 'CAJAMEP', 'Española']
        const isCustom = data.mutualista && !knownMutualistas.includes(data.mutualista)
        const nextForm = {
          name: data.name ?? '',
          nickname: data.nickname ?? '',
          position: data.position ?? '',
          dorsal: data.dorsal?.toString() ?? '',
          birth_date: data.birth_date ?? '',
          height_cm: data.height_cm?.toString() ?? '',
          weight_kg: data.weight_kg?.toString() ?? '',
          mutualista: isCustom ? 'Otra' : (data.mutualista ?? ''),
          mutualista_custom: isCustom ? data.mutualista : '',
          phone: data.phone ?? '',
          emergency_contact: data.emergency_contact ?? '',
          emergency_phone: data.emergency_phone ?? '',
          jersey_size: data.jersey_size ?? '',
          dominant_foot: data.dominant_foot ?? '',
          notes: data.notes ?? '',
          fichaje_pago: data.fichaje_pago ? 'true' : 'false',
        }
        setForm(nextForm)
        initialSnapshotRef.current = JSON.stringify({
          form: nextForm,
          photoUrl: nextPhotoUrl,
        })
      }

      if (accessRes?.ok) {
        const accessData = await accessRes.json()
        setAccessInfo(accessData)
      }
      setAccessLoading(false)
      setLoading(false)
    }
    load()
  }, [id, supabase])

  const currentSnapshot = useMemo(() => JSON.stringify({ form, photoUrl }), [form, photoUrl])
  const hasUnsavedChanges = Boolean(initialSnapshotRef.current) && currentSnapshot !== initialSnapshotRef.current

  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (!hasUnsavedChanges) return
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedChanges])

  function confirmDiscardChanges() {
    if (!hasUnsavedChanges) return true
    return window.confirm('Tenés cambios sin guardar. ¿Querés salir igual?')
  }

  function set(field: string, value: string) {
    setForm(f => ({ ...f, [field]: value }))
    setSaveMessage('')
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError('')
    setSaveMessage('')

    const mutualista = form.mutualista === 'Otra' ? form.mutualista_custom : form.mutualista

    const res = await fetch(`/api/players/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.name,
        nickname: form.nickname,
        position: form.position || null,
        dorsal: form.dorsal ? parseInt(form.dorsal) : null,
        birth_date: form.birth_date || null,
        height_cm: form.height_cm ? parseInt(form.height_cm) : null,
        weight_kg: form.weight_kg ? parseInt(form.weight_kg) : null,
        mutualista: mutualista || null,
        phone: form.phone || null,
        emergency_contact: form.emergency_contact || null,
        emergency_phone: form.emergency_phone || null,
        jersey_size: form.jersey_size || null,
        dominant_foot: form.dominant_foot || null,
        notes: form.notes || null,
        fichaje_pago: form.fichaje_pago === 'true',
        photo_url: photoUrl,
      }),
    })

    const data = await res.json()
    if (!res.ok || data.error) {
      setError(data.error ?? 'Error al guardar')
      setSaving(false)
      return
    }

    initialSnapshotRef.current = JSON.stringify({
      form,
      photoUrl,
    })
    setSaveMessage('Cambios guardados')
    setSaving(false)
    router.refresh()
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingPhoto(true)
    const formData = new FormData()
    formData.append('file', file)
    const res = await fetch(`/api/players/${id}/photo`, { method: 'POST', body: formData })
    const data = await res.json()
    if (res.ok && data.photo_url) {
      setPhotoUrl(data.photo_url)
      setSaveMessage('')
    } else {
      setError(data.error ?? 'Error al subir foto')
    }
    setUploadingPhoto(false)
  }

  async function openGalleryPicker() {
    setShowGalleryPicker(true)
    if (galleryPhotos.length > 0) return
    setLoadingGallery(true)
    try {
      const res = await fetch('/api/photos?limit=200')
      if (res.ok) {
        const data = await res.json()
        setGalleryPhotos(data.photos ?? [])
      }
    } finally {
      setLoadingGallery(false)
    }
  }

  async function pickGalleryPhoto(url: string) {
    setSettingGalleryPhoto(true)
    const res = await fetch(`/api/players/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ photo_url: url }),
    })
    if (res.ok) {
      setPhotoUrl(url)
      setShowGalleryPicker(false)
      setSaveMessage('')
    } else {
      const data = await res.json()
      setError(data.error ?? 'Error al guardar foto')
    }
    setSettingGalleryPhoto(false)
  }

  async function generateOnboardingLink() {
    setSendingInvite(true)
    setError('')
    try {
      const res = await fetch(`/api/players/${id}/access`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok || data.error) {
        setError(data.error ?? 'No se pudo generar el link de acceso')
        return
      }
      setAccessInfo((current) => ({
        email: data.email ?? current?.email ?? null,
        last_sign_in_at: current?.last_sign_in_at ?? null,
        created_at: current?.created_at ?? null,
      }))
      setAccessLink(data.access_link ?? data.onboarding_link ?? null)
    } finally {
      setSendingInvite(false)
    }
  }

  async function copyAccessLink() {
    if (!accessLink) return
    await navigator.clipboard.writeText(accessLink)
    setCopiedInvite(true)
    setTimeout(() => setCopiedInvite(false), 2000)
  }

  async function deletePlayer() {
    const confirmed = window.confirm('¿Eliminar este jugador? También se borrará su acceso y su perfil.')
    if (!confirmed) return

    setDeleting(true)
    setError('')

    const res = await fetch(`/api/players/${id}`, { method: 'DELETE' })
    const data = await res.json().catch(() => null)
    setDeleting(false)

    if (!res.ok || data?.error) {
      setError(data?.error ?? 'No se pudo eliminar el jugador')
      return
    }

    router.push('/jugadores')
    router.refresh()
  }

  if (loading) return <div className="text-gray-500 py-12 text-center">Cargando...</div>

  return (
    <div className="max-w-xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href={`/jugadores/${id}`}
          onClick={(e) => {
            if (confirmDiscardChanges()) return
            e.preventDefault()
          }}
          className="text-gray-500 hover:text-white transition-colors"
        >
          <ChevronLeft size={20} />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-white">Editar jugador</h1>
          <p className="text-gray-400 text-sm mt-0.5">{form.name}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {saveMessage && (
          <div className="bg-green-900/30 border border-green-700 rounded-lg px-4 py-3 text-green-300 text-sm flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{saveMessage}</span>
          </div>
        )}

        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wide">Acceso del jugador</h2>
              <p className="text-sm text-gray-500 mt-1">Gestioná el mail y generá un link de acceso directo para el jugador.</p>
            </div>
            {accessLoading && <span className="text-xs text-gray-600">Cargando…</span>}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="bg-gray-950 border border-gray-800 rounded-lg px-4 py-3">
              <p className="text-xs uppercase tracking-widest text-gray-500 mb-1">Email</p>
              <p className="text-sm text-white break-all">{accessInfo?.email ?? 'Sin email asociado'}</p>
            </div>
            <div className="bg-gray-950 border border-gray-800 rounded-lg px-4 py-3">
              <p className="text-xs uppercase tracking-widest text-gray-500 mb-1">Último ingreso</p>
              <p className="text-sm text-white">
                {accessInfo?.last_sign_in_at
                  ? new Date(accessInfo.last_sign_in_at).toLocaleString('es-UY')
                  : 'Todavía no ingresó'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={generateOnboardingLink}
              disabled={sendingInvite}
              className="inline-flex items-center gap-2 bg-gray-800 border border-gray-700 text-gray-300 hover:text-white hover:border-green-500 transition-colors text-sm font-medium px-4 py-2 rounded-lg disabled:opacity-50"
            >
              <Send size={15} />
              {sendingInvite ? 'Generando…' : 'Generar link de acceso'}
            </button>
            {accessLink && (
              <button
                type="button"
                onClick={copyAccessLink}
                className="inline-flex items-center gap-2 bg-green-600 hover:bg-green-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
              >
                <Copy size={15} />
                {copiedInvite ? 'Link copiado' : 'Copiar link'}
              </button>
            )}
          </div>

          {accessLink && (
            <div className="bg-gray-950 border border-gray-800 rounded-lg px-4 py-3 text-xs text-gray-400 break-all">
              {accessLink}
            </div>
          )}
        </div>

        {/* Photo upload */}
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-4">Foto de perfil</h2>
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-full bg-gray-800 overflow-hidden shrink-0">
              {photoUrl ? (
                <img src={photoUrl} alt="Foto" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-gray-600 text-2xl font-black">
                  {form.name ? form.name[0].toUpperCase() : '?'}
                </div>
              )}
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handlePhotoUpload}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingPhoto}
                  className="flex items-center gap-2 bg-gray-800 border border-gray-700 text-gray-300 hover:text-white hover:border-green-500 transition-colors text-sm font-medium px-4 py-2 rounded-lg disabled:opacity-50"
                >
                  <Camera size={15} />
                  {uploadingPhoto ? 'Subiendo...' : 'Desde dispositivo'}
                </button>
                <button
                  type="button"
                  onClick={openGalleryPicker}
                  disabled={uploadingPhoto}
                  className="flex items-center gap-2 bg-gray-800 border border-gray-700 text-gray-300 hover:text-white hover:border-green-500 transition-colors text-sm font-medium px-4 py-2 rounded-lg disabled:opacity-50"
                >
                  <Images size={15} />
                  Desde galería
                </button>
              </div>
              <p className="text-xs text-gray-600 mt-1.5">JPG, PNG o WEBP · Máx. 5MB (dispositivo)</p>
            </div>
          </div>
        </div>

        <Section title="Datos básicos">
          <Field label="Nombre completo *">
            <input required value={form.name} onChange={e => set('name', e.target.value)} className={input} />
          </Field>
          <Field label="Apodo">
            <input value={form.nickname} onChange={e => set('nickname', e.target.value)} className={input} placeholder="El Tanque" />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Posición">
              <select value={form.position} onChange={e => set('position', e.target.value)} className={input}>
                <option value="">— Seleccionar —</option>
                {positions.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </Field>
            <Field label="Dorsal">
              <input type="number" min="1" max="99" value={form.dorsal}
                onChange={e => set('dorsal', e.target.value)} className={input} placeholder="10" />
            </Field>
          </div>
          <Field label="Fichaje pago">
            <select value={form.fichaje_pago} onChange={e => set('fichaje_pago', e.target.value)} className={input}>
              <option value="false">No</option>
              <option value="true">Sí — Fichaje pago</option>
            </select>
          </Field>
        </Section>

        <Section title="Datos físicos">
          <Field label="Fecha de nacimiento">
            <input type="date" value={form.birth_date} onChange={e => set('birth_date', e.target.value)} className={input} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Estatura (cm)">
              <input type="number" value={form.height_cm} onChange={e => set('height_cm', e.target.value)} className={input} placeholder="178" />
            </Field>
            <Field label="Peso (kg)">
              <input type="number" value={form.weight_kg} onChange={e => set('weight_kg', e.target.value)} className={input} placeholder="75" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Pie dominante">
              <select value={form.dominant_foot} onChange={e => set('dominant_foot', e.target.value)} className={input}>
                <option value="">— Seleccionar —</option>
                {feet.map(f => <option key={f} value={f}>{f.charAt(0).toUpperCase() + f.slice(1)}</option>)}
              </select>
            </Field>
            <Field label="Talle camiseta">
              <select value={form.jersey_size} onChange={e => set('jersey_size', e.target.value)} className={input}>
                <option value="">— Seleccionar —</option>
                {sizes.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
          </div>
        </Section>

        <Section title="Salud y contacto">
          <Field label="Mutualista">
            <select value={form.mutualista} onChange={e => set('mutualista', e.target.value)} className={input}>
              <option value="">— Seleccionar —</option>
              {mutualistas.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>
          {form.mutualista === 'Otra' && (
            <Field label="¿Cuál?">
              <input value={form.mutualista_custom} onChange={e => set('mutualista_custom', e.target.value)} className={input} />
            </Field>
          )}
          <Field label="Teléfono">
            <input type="tel" value={form.phone} onChange={e => set('phone', e.target.value)} className={input} placeholder="099 123 456" />
          </Field>
          <Field label="Contacto de emergencia">
            <input value={form.emergency_contact} onChange={e => set('emergency_contact', e.target.value)} className={input} />
          </Field>
          <Field label="Teléfono de emergencia">
            <input type="tel" value={form.emergency_phone} onChange={e => set('emergency_phone', e.target.value)} className={input} />
          </Field>
        </Section>

        <Section title="Notas">
          <textarea value={form.notes} onChange={e => set('notes', e.target.value)}
            rows={3} className={`${input} resize-none`} placeholder="Lesiones previas, observaciones..." />
        </Section>

        {error && (
          <div className="bg-red-900/30 border border-red-700 rounded-lg px-4 py-3 text-red-400 text-sm">{error}</div>
        )}

        <div className="flex gap-3 pb-8">
          <Link href={`/jugadores/${id}`}
            onClick={(e) => {
              if (confirmDiscardChanges()) return
              e.preventDefault()
            }}
            className="flex-1 text-center py-2.5 rounded-lg border border-gray-700 text-gray-400 hover:text-white transition-colors text-sm font-medium">
            Cancelar
          </Link>
          <button type="button" onClick={deletePlayer} disabled={deleting}
            className="flex items-center justify-center gap-2 px-4 rounded-lg border border-red-800 text-red-300 hover:bg-red-950/40 transition-colors text-sm font-medium disabled:opacity-50">
            <Trash2 size={15} />
            {deleting ? 'Eliminando...' : 'Eliminar'}
          </button>
          <button type="submit" disabled={saving}
            className="flex-1 flex items-center justify-center gap-2 bg-green-600 hover:bg-green-500 disabled:bg-gray-700 text-white font-semibold py-2.5 rounded-lg transition-colors text-sm">
            <Save size={16} />
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </form>

      {/* Gallery picker modal */}
      {showGalleryPicker && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setShowGalleryPicker(false)}>
          <div className="bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-2xl max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
              <h3 className="font-bold text-white">Elegir foto de la galería</h3>
              <button type="button" onClick={() => setShowGalleryPicker(false)} className="text-gray-400 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>
            <div className="overflow-y-auto p-4">
              {loadingGallery ? (
                <div className="flex items-center justify-center py-12 text-gray-500">
                  <div className="w-5 h-5 rounded-full border-2 border-gray-600 border-t-green-500 animate-spin mr-3" />
                  Cargando galería...
                </div>
              ) : galleryPhotos.length === 0 ? (
                <p className="text-gray-500 text-sm text-center py-12">No hay fotos en la galería aún.</p>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {galleryPhotos.map(photo => (
                    <button
                      key={photo.id}
                      type="button"
                      disabled={settingGalleryPhoto}
                      onClick={() => pickGalleryPhoto(photo.url)}
                      className="group relative aspect-square rounded-xl overflow-hidden bg-gray-800 focus:outline-none focus:ring-2 focus:ring-green-500 hover:ring-2 hover:ring-green-500 transition-all disabled:opacity-50"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photo.url} alt={photo.caption ?? 'Foto'} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                        <span className="opacity-0 group-hover:opacity-100 bg-green-600 text-white text-xs font-bold px-2 py-1 rounded-lg transition-opacity">
                          Usar
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-4">
      <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wide">{title}</h2>
      {children}
    </div>
  )
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-300 mb-1.5">{label}</label>
      {children}
    </div>
  )
}
