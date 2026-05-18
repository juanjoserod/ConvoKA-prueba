'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft, Save, ImagePlus, X } from 'lucide-react'

const HL = "Space Grotesk, sans-serif"
const input = 'w-full bg-[#f3f3f3] border border-[#eeeeee] rounded-lg px-3 py-2.5 text-[#1a1c1c] text-sm placeholder-[#9e9e9e] focus:outline-none focus:border-[#006a37] transition-colors'

const badges = ['Club', 'Torneo', 'Plantel', 'Pagos', 'Galería', 'Aviso']

export default function EditarNoticiaPage() {
  const router = useRouter()
  const { id } = useParams<{ id: string }>()
  const fileRef = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ title: '', content: '', badge: 'Club', image_url: '' })

  useEffect(() => {
    fetch('/api/news')
      .then(r => r.json())
      .then((data: Array<{ id: string; title: string; content: string | null; badge: string | null; image_url: string | null }>) => {
        const item = data.find(n => n.id === id)
        if (item) {
          setForm({
            title: item.title ?? '',
            content: item.content ?? '',
            badge: item.badge ?? 'Club',
            image_url: item.image_url ?? '',
          })
        }
        setLoading(false)
      })
  }, [id])

  function set(field: string, value: string) {
    setForm(f => ({ ...f, [field]: value }))
  }

  async function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setError('')
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch('/api/news/image', { method: 'POST', body: fd })
    const data = await res.json()
    if (res.ok && data.image_url) {
      setForm(f => ({ ...f, image_url: data.image_url }))
    } else {
      setError(data.error ?? 'Error al subir imagen')
    }
    setUploading(false)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError('')

    const res = await fetch(`/api/news/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: form.title,
        content: form.content || null,
        badge: form.badge || 'Club',
        image_url: form.image_url || null,
      }),
    })

    const data = await res.json()
    if (!res.ok || data.error) {
      setError(data.error ?? 'Error al guardar')
      setSaving(false)
      return
    }

    router.push('/admin/noticias')
    router.refresh()
  }

  if (loading) return <div className="text-[#5f5e5e] py-12 text-center text-sm">Cargando...</div>

  return (
    <div className="max-w-xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/admin/noticias" className="text-[#5f5e5e] hover:text-[#1a1c1c] transition-colors">
          <ChevronLeft size={20} />
        </Link>
        <h1 className="text-2xl font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>Editar noticia</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="bg-white rounded-2xl shadow-sm p-5 space-y-4">

          <div>
            <label className="block text-xs font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>
              Título *
            </label>
            <input required value={form.title} onChange={e => set('title', e.target.value)} className={input} />
          </div>

          <div>
            <label className="block text-xs font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>
              Categoría
            </label>
            <select value={form.badge} onChange={e => set('badge', e.target.value)} className={input}>
              {badges.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>

          <div>
            <label className="block text-xs font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>
              Contenido
            </label>
            <textarea
              value={form.content}
              onChange={e => set('content', e.target.value)}
              rows={5}
              className={`${input} resize-none`}
            />
          </div>

          {/* Image upload */}
          <div>
            <label className="block text-xs font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>
              Imagen (opcional)
            </label>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleImageSelect} />

            {form.image_url ? (
              <div className="relative rounded-xl overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={form.image_url} alt="Preview" className="w-full h-40 object-cover" />
                <button
                  type="button"
                  onClick={() => { setForm(f => ({ ...f, image_url: '' })); if (fileRef.current) fileRef.current.value = '' }}
                  className="absolute top-2 right-2 bg-[#1a1c1c]/70 text-white rounded-full p-1 hover:bg-[#1a1c1c] transition-colors"
                >
                  <X size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="absolute bottom-2 right-2 bg-white/90 text-[#1a1c1c] text-xs font-bold px-3 py-1.5 rounded-lg hover:bg-white transition-colors"
                  style={{ fontFamily: HL }}
                >
                  {uploading ? 'Subiendo...' : 'Cambiar'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="w-full flex flex-col items-center justify-center gap-2 border-2 border-dashed border-[#eeeeee] rounded-xl py-8 text-[#5f5e5e] hover:border-[#006a37] hover:text-[#006a37] transition-colors disabled:opacity-50"
              >
                <ImagePlus size={24} strokeWidth={1.5} />
                <span className="text-xs font-bold" style={{ fontFamily: HL }}>
                  {uploading ? 'Subiendo...' : 'Clic para subir imagen'}
                </span>
                <span className="text-[10px] opacity-60">JPG, PNG o WEBP</span>
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="bg-[#ffdad6] border border-[#ba1a1a]/20 rounded-lg px-4 py-3 text-[#ba1a1a] text-sm">{error}</div>
        )}

        <div className="flex gap-3 pb-8">
          <Link href="/admin/noticias"
            className="flex-1 text-center py-2.5 rounded-xl border border-[#eeeeee] text-[#5f5e5e] hover:text-[#1a1c1c] transition-colors text-sm font-bold"
            style={{ fontFamily: HL }}>
            Cancelar
          </Link>
          <button type="submit" disabled={saving || uploading}
            className="flex-1 flex items-center justify-center gap-2 bg-[#006a37] hover:bg-[#008647] disabled:bg-[#eeeeee] disabled:text-[#9e9e9e] text-white font-black py-2.5 rounded-xl transition-colors text-sm"
            style={{ fontFamily: HL }}>
            <Save size={16} />
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </div>
  )
}
