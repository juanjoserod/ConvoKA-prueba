'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, ChevronLeft, Copy, Save } from 'lucide-react'
import Link from 'next/link'

const positions = ['Arquero', 'Defensa', 'Mediocampista', 'Delantero']
const sizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
const feet = ['derecho', 'izquierdo', 'ambidiestro']
const mutualistas = ['CASMU', 'SEMM', 'BLUE CROSS', 'MÉDICA URUGUAYA', 'COSEM', 'SUMMUM', 'CAJAMEP', 'Otra']

export default function NuevoJugadorPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<{ id: string; name: string; email: string; access_link: string | null } | null>(null)
  const [copied, setCopied] = useState(false)

  const [form, setForm] = useState({
    name: '',
    nickname: '',
    email: '',
    position: '',
    dorsal: '',
    birth_date: '',
    height_cm: '',
    weight_kg: '',
    mutualista: '',
    mutualista_custom: '',
    phone: '',
    emergency_contact: '',
    emergency_phone: '',
    jersey_size: '',
    dominant_foot: '',
    notes: '',
  })

  function set(field: string, value: string) {
    setForm(f => ({ ...f, [field]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const mutualista = form.mutualista === 'Otra' ? form.mutualista_custom : form.mutualista

    const res = await fetch('/api/players', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.name,
        email: form.email || undefined,
        nickname: form.nickname || undefined,
        position: form.position || undefined,
        dorsal: form.dorsal ? parseInt(form.dorsal) : undefined,
        birth_date: form.birth_date || undefined,
        height_cm: form.height_cm ? parseInt(form.height_cm) : undefined,
        weight_kg: form.weight_kg ? parseInt(form.weight_kg) : undefined,
        mutualista: mutualista || undefined,
        phone: form.phone || undefined,
        emergency_contact: form.emergency_contact || undefined,
        emergency_phone: form.emergency_phone || undefined,
        jersey_size: form.jersey_size || undefined,
        dominant_foot: form.dominant_foot || undefined,
        notes: form.notes || undefined,
      }),
    })

    const data = await res.json()

    if (!res.ok || data.error) {
      setError(data.error ?? 'Error al guardar')
      setLoading(false)
      return
    }

    setCreated({
      id: data.id,
      name: data.name,
      email: data.email,
      access_link: data.access_link ?? data.onboarding_link ?? null,
    })
    setLoading(false)
  }

  async function copyLink() {
    if (!created?.access_link) return
    await navigator.clipboard.writeText(created.access_link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (created) {
    return (
      <div className="max-w-xl space-y-6">
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-full bg-green-950/60 border border-green-700/50 flex items-center justify-center shrink-0">
              <CheckCircle2 size={20} className="text-green-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white">Jugador creado</h1>
              <p className="text-gray-400 text-sm mt-1">
                {created.name} ya tiene usuario con el mail {created.email}.
              </p>
            </div>
          </div>

          <div className="bg-gray-950 border border-gray-800 rounded-xl p-4 space-y-2">
            <p className="text-xs uppercase tracking-widest text-gray-500">Acceso</p>
            <p className="text-sm text-gray-300">
              Compartile este link para que entre directo con su mail, sin necesidad de contraseña inicial.
            </p>
            {created.access_link ? (
              <div className="space-y-3">
                <div className="text-xs text-gray-500 break-all bg-gray-900 rounded-lg px-3 py-3 border border-gray-800">
                  {created.access_link}
                </div>
                <button
                  type="button"
                  onClick={copyLink}
                  className="inline-flex items-center gap-2 bg-green-600 hover:bg-green-500 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
                >
                  <Copy size={15} />
                  {copied ? 'Link copiado' : 'Copiar link'}
                </button>
              </div>
            ) : (
              <p className="text-sm text-amber-300">No se pudo generar el link de acceso.</p>
            )}
          </div>

          <div className="flex gap-3">
            <Link
              href={`/admin/jugadores/${created.id}/editar`}
              className="flex-1 text-center py-2.5 rounded-lg border border-gray-700 text-gray-300 hover:text-white hover:border-gray-600 transition-colors text-sm font-medium"
            >
              Abrir jugador
            </Link>
            <button
              type="button"
              onClick={() => router.push('/jugadores')}
              className="flex-1 bg-green-600 hover:bg-green-500 text-white font-semibold py-2.5 rounded-lg transition-colors text-sm"
            >
              Ir al plantel
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/jugadores" className="text-gray-500 hover:text-white transition-colors">
          <ChevronLeft size={20} />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-white">Nuevo jugador</h1>
          <p className="text-gray-400 text-sm mt-0.5">Completá los datos del jugador</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">

        {/* Datos básicos */}
        <Section title="Datos básicos">
          <Field label="Nombre completo *">
            <input required value={form.name} onChange={e => set('name', e.target.value)}
              className={input} placeholder="Juan García" />
          </Field>
          <Field label="Apodo">
            <input value={form.nickname} onChange={e => set('nickname', e.target.value)}
              className={input} placeholder="El Tanque" />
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
          <Field label="Email (para login)">
            <input type="email" value={form.email} onChange={e => set('email', e.target.value)}
              className={input} placeholder="jugador@email.com" required />
            <p className="text-xs text-gray-600 mt-1">Se usará para crear su usuario y mandarle un link de acceso por mail</p>
          </Field>
        </Section>

        {/* Datos físicos */}
        <Section title="Datos físicos">
          <Field label="Fecha de nacimiento">
            <input type="date" value={form.birth_date} onChange={e => set('birth_date', e.target.value)}
              className={input} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Estatura (cm)">
              <input type="number" min="140" max="220" value={form.height_cm}
                onChange={e => set('height_cm', e.target.value)} className={input} placeholder="178" />
            </Field>
            <Field label="Peso (kg)">
              <input type="number" min="40" max="150" value={form.weight_kg}
                onChange={e => set('weight_kg', e.target.value)} className={input} placeholder="75" />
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

        {/* Salud y contacto */}
        <Section title="Salud y contacto">
          <Field label="Mutualista">
            <select value={form.mutualista} onChange={e => set('mutualista', e.target.value)} className={input}>
              <option value="">— Seleccionar —</option>
              {mutualistas.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>
          {form.mutualista === 'Otra' && (
            <Field label="¿Cuál?">
              <input value={form.mutualista_custom} onChange={e => set('mutualista_custom', e.target.value)}
                className={input} placeholder="Nombre de la mutualista" />
            </Field>
          )}
          <Field label="Teléfono">
            <input type="tel" value={form.phone} onChange={e => set('phone', e.target.value)}
              className={input} placeholder="099 123 456" />
          </Field>
          <Field label="Contacto de emergencia">
            <input value={form.emergency_contact} onChange={e => set('emergency_contact', e.target.value)}
              className={input} placeholder="María García (mamá)" />
          </Field>
          <Field label="Teléfono de emergencia">
            <input type="tel" value={form.emergency_phone} onChange={e => set('emergency_phone', e.target.value)}
              className={input} placeholder="098 654 321" />
          </Field>
        </Section>

        {/* Notas */}
        <Section title="Notas">
          <textarea value={form.notes} onChange={e => set('notes', e.target.value)}
            rows={3} className={`${input} resize-none`}
            placeholder="Lesiones previas, observaciones, etc." />
        </Section>

        {error && (
          <div className="bg-red-900/30 border border-red-700 rounded-lg px-4 py-3 text-red-400 text-sm">
            {error}
          </div>
        )}

        <div className="flex gap-3 pb-8">
          <Link href="/jugadores"
            className="flex-1 text-center py-2.5 rounded-lg border border-gray-700 text-gray-400 hover:text-white hover:border-gray-600 transition-colors text-sm font-medium">
            Cancelar
          </Link>
          <button type="submit" disabled={loading}
            className="flex-1 flex items-center justify-center gap-2 bg-green-600 hover:bg-green-500 disabled:bg-gray-700 text-white font-semibold py-2.5 rounded-lg transition-colors text-sm">
            <Save size={16} />
            {loading ? 'Guardando...' : 'Guardar jugador'}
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

const input = 'w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5 text-white text-sm placeholder-gray-600 focus:outline-none focus:border-green-500 transition-colors'
