'use client'

import { useMemo, useRef, useState } from 'react'
import { Camera, CheckCircle2, Save, User } from 'lucide-react'

const positions = ['Arquero', 'Defensa', 'Mediocampista', 'Delantero']
const sizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
const feet = ['derecho', 'izquierdo', 'ambidiestro']
const mutualistas = ['CASMU', 'SEMM', 'BLUE CROSS', 'MÉDICA URUGUAYA', 'COSEM', 'SUMMUM', 'CAJAMEP', 'Española', 'Otra']
const input = 'w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-white text-sm placeholder-gray-600 focus:outline-none focus:border-green-500 transition-colors'

type ProfileData = {
  id: string
  name: string
  nickname: string | null
  position: string | null
  dorsal: number | null
  photo_url: string | null
  birth_date?: string | null
  height_cm?: number | null
  weight_kg?: number | null
  mutualista?: string | null
  phone?: string | null
  emergency_contact?: string | null
  emergency_phone?: string | null
  jersey_size?: string | null
  dominant_foot?: string | null
  notes?: string | null
}

export default function MiPerfilForm({ profile }: { profile: ProfileData }) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [saving, setSaving] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [error, setError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')
  const [photoUrl, setPhotoUrl] = useState<string | null>(profile.photo_url ?? null)
  const knownMutualistas = mutualistas.filter((item) => item !== 'Otra')
  const isCustomMutualista = profile.mutualista && !knownMutualistas.includes(profile.mutualista)
  const [form, setForm] = useState({
    name: profile.name ?? '',
    nickname: profile.nickname ?? '',
    position: profile.position ?? '',
    dorsal: profile.dorsal?.toString() ?? '',
    birth_date: profile.birth_date ?? '',
    height_cm: profile.height_cm?.toString() ?? '',
    weight_kg: profile.weight_kg?.toString() ?? '',
    mutualista: isCustomMutualista ? 'Otra' : (profile.mutualista ?? ''),
    mutualista_custom: isCustomMutualista ? profile.mutualista ?? '' : '',
    phone: profile.phone ?? '',
    emergency_contact: profile.emergency_contact ?? '',
    emergency_phone: profile.emergency_phone ?? '',
    jersey_size: profile.jersey_size ?? '',
    dominant_foot: profile.dominant_foot ?? '',
    notes: profile.notes ?? '',
  })
  const [initialSnapshot, setInitialSnapshot] = useState(() =>
    JSON.stringify({
      form: {
        name: profile.name ?? '',
        nickname: profile.nickname ?? '',
        position: profile.position ?? '',
        dorsal: profile.dorsal?.toString() ?? '',
        birth_date: profile.birth_date ?? '',
        height_cm: profile.height_cm?.toString() ?? '',
        weight_kg: profile.weight_kg?.toString() ?? '',
        mutualista: isCustomMutualista ? 'Otra' : (profile.mutualista ?? ''),
        mutualista_custom: isCustomMutualista ? profile.mutualista ?? '' : '',
        phone: profile.phone ?? '',
        emergency_contact: profile.emergency_contact ?? '',
        emergency_phone: profile.emergency_phone ?? '',
        jersey_size: profile.jersey_size ?? '',
        dominant_foot: profile.dominant_foot ?? '',
        notes: profile.notes ?? '',
      },
      photoUrl: profile.photo_url ?? null,
    }),
  )

  const currentSnapshot = useMemo(() => JSON.stringify({ form, photoUrl }), [form, photoUrl])
  const hasUnsavedChanges = currentSnapshot !== initialSnapshot

  function set(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
    setSaveMessage('')
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError('')
    setSaveMessage('')

    const mutualista = form.mutualista === 'Otra' ? form.mutualista_custom : form.mutualista

    const res = await fetch('/api/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.name,
        nickname: form.nickname || null,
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
        photo_url: photoUrl,
      }),
    })

    const data = await res.json().catch(() => null)
    setSaving(false)

    if (!res.ok || data?.error) {
      setError(data?.error ?? 'No se pudo guardar tu perfil')
      return
    }

    setInitialSnapshot(JSON.stringify({ form, photoUrl }))
    setSaveMessage('Cambios guardados')
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    setUploadingPhoto(true)
    setError('')
    setSaveMessage('')

    const formData = new FormData()
    formData.append('file', file)
    const res = await fetch(`/api/players/${profile.id}/photo`, { method: 'POST', body: formData })
    const data = await res.json().catch(() => null)
    setUploadingPhoto(false)

    if (!res.ok || !data?.photo_url) {
      setError(data?.error ?? 'No se pudo subir la foto')
      return
    }

    setPhotoUrl(data.photo_url)
  }

  return (
    <div className="max-w-2xl space-y-6 pb-8">
      <div>
        <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#006a37]">
          Tu cuenta
        </span>
        <h1 className="text-4xl md:text-5xl font-black tracking-tighter text-[#1a1c1c] mt-1">
          Mi perfil
        </h1>
        <p className="text-sm text-[#5f5e5e] mt-2">
          Completá o actualizá tus datos personales y deportivos.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {saveMessage && (
          <div className="bg-green-900/30 border border-green-700 rounded-lg px-4 py-3 text-green-300 text-sm flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{saveMessage}</span>
          </div>
        )}

        {error && (
          <div className="bg-red-900/30 border border-red-700 rounded-lg px-4 py-3 text-red-400 text-sm">
            {error}
          </div>
        )}

        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-4">Foto de perfil</h2>
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 bg-gray-800 rounded-full overflow-hidden flex items-center justify-center shrink-0">
              {photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoUrl} alt={form.name} className="w-full h-full object-cover" />
              ) : (
                <User size={28} className="text-gray-600" />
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
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingPhoto}
                className="inline-flex items-center gap-2 bg-gray-800 border border-gray-700 text-gray-300 hover:text-white hover:border-green-500 transition-colors text-sm font-medium px-4 py-2 rounded-lg disabled:opacity-50"
              >
                <Camera size={15} />
                {uploadingPhoto ? 'Subiendo...' : 'Cambiar foto'}
              </button>
              <p className="text-xs text-gray-600 mt-1.5">JPG, PNG o WEBP · Máx. 5MB</p>
            </div>
          </div>
        </div>

        <Section title="Datos básicos">
          <Field label="Nombre completo">
            <input value={form.name} onChange={(e) => set('name', e.target.value)} className={input} />
          </Field>
          <Field label="Apodo">
            <input value={form.nickname} onChange={(e) => set('nickname', e.target.value)} className={input} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Posición">
              <select value={form.position} onChange={(e) => set('position', e.target.value)} className={input}>
                <option value="">— Seleccionar —</option>
                {positions.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </Field>
            <Field label="Dorsal">
              <input type="number" min="1" max="99" value={form.dorsal} onChange={(e) => set('dorsal', e.target.value)} className={input} />
            </Field>
          </div>
        </Section>

        <Section title="Datos físicos">
          <Field label="Fecha de nacimiento">
            <input type="date" value={form.birth_date} onChange={(e) => set('birth_date', e.target.value)} className={input} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Estatura (cm)">
              <input type="number" value={form.height_cm} onChange={(e) => set('height_cm', e.target.value)} className={input} />
            </Field>
            <Field label="Peso (kg)">
              <input type="number" value={form.weight_kg} onChange={(e) => set('weight_kg', e.target.value)} className={input} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Pie dominante">
              <select value={form.dominant_foot} onChange={(e) => set('dominant_foot', e.target.value)} className={input}>
                <option value="">— Seleccionar —</option>
                {feet.map((foot) => <option key={foot} value={foot}>{foot.charAt(0).toUpperCase() + foot.slice(1)}</option>)}
              </select>
            </Field>
            <Field label="Talle camiseta">
              <select value={form.jersey_size} onChange={(e) => set('jersey_size', e.target.value)} className={input}>
                <option value="">— Seleccionar —</option>
                {sizes.map((size) => <option key={size} value={size}>{size}</option>)}
              </select>
            </Field>
          </div>
        </Section>

        <Section title="Salud y contacto">
          <Field label="Mutualista">
            <select value={form.mutualista} onChange={(e) => set('mutualista', e.target.value)} className={input}>
              <option value="">— Seleccionar —</option>
              {mutualistas.map((mutualista) => <option key={mutualista} value={mutualista}>{mutualista}</option>)}
            </select>
          </Field>
          {form.mutualista === 'Otra' && (
            <Field label="¿Cuál?">
              <input value={form.mutualista_custom} onChange={(e) => set('mutualista_custom', e.target.value)} className={input} />
            </Field>
          )}
          <Field label="Teléfono">
            <input value={form.phone} onChange={(e) => set('phone', e.target.value)} className={input} />
          </Field>
          <Field label="Contacto de emergencia">
            <input value={form.emergency_contact} onChange={(e) => set('emergency_contact', e.target.value)} className={input} />
          </Field>
          <Field label="Teléfono de emergencia">
            <input value={form.emergency_phone} onChange={(e) => set('emergency_phone', e.target.value)} className={input} />
          </Field>
        </Section>

        <Section title="Notas">
          <textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={4} className={`${input} resize-none`} />
        </Section>

        <div className="flex items-center justify-between gap-4">
          <p className="text-xs text-[#5f5e5e]">
            {hasUnsavedChanges ? 'Tenés cambios sin guardar.' : 'Todo guardado.'}
          </p>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 bg-[#006a37] hover:bg-[#008647] disabled:bg-[#9bb7a6] text-white font-semibold py-2.5 px-5 rounded-lg transition-colors text-sm"
          >
            <Save size={16} />
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </form>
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
