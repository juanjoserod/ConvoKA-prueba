'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft, Save } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

const HL = "Space Grotesk, sans-serif"
const input = 'w-full bg-[#f3f3f3] border border-[#eeeeee] rounded-lg px-3 py-2.5 text-[#1a1c1c] text-sm placeholder-[#9e9e9e] focus:outline-none focus:border-[#006a37] transition-colors'

const paymentTypes = [
  { value: 'cuota_mensual', label: 'Cuota mensual' },
  { value: 'cuota_copa', label: 'Cuota Copa de Verano' },
  { value: 'fichaje', label: 'Fichaje' },
  { value: 'partido', label: 'Pago por partido' },
  { value: 'multa', label: 'Multa' },
  { value: 'otro', label: 'Otro' },
]

interface Player { id: string; name: string; nickname: string | null }

export default function NuevoPagoPage() {
  const router = useRouter()
  const supabase = createClient()
  const [players, setPlayers] = useState<Player[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    player_id: '',
    month: new Date().toISOString().slice(0, 7),
    amount: '400',
    paid: false,
    payment_type: 'cuota_mensual',
    rival: '',
    notes: '',
  })

  useEffect(() => {
    supabase.from('profiles').select('id, name, nickname').eq('role', 'jugador').order('name')
      .then(({ data }) => setPlayers(data ?? []))
  }, [supabase])

  function set(field: string, value: string | boolean) {
    setForm(f => ({ ...f, [field]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError('')

    const res = await fetch('/api/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        player_id: form.player_id,
        month: form.month,
        amount: parseFloat(form.amount),
        paid: form.paid,
        payment_type: form.payment_type,
        rival: form.rival || null,
        notes: form.notes || null,
      }),
    })

    const data = await res.json()
    if (!res.ok || data.error) {
      setError(data.error ?? 'Error al guardar')
      setSaving(false)
      return
    }

    router.push('/pagos')
    router.refresh()
  }

  return (
    <div className="max-w-xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/pagos" className="text-[#5f5e5e] hover:text-[#1a1c1c] transition-colors">
          <ChevronLeft size={20} />
        </Link>
        <div>
          <h1 className="text-2xl font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>Nuevo pago</h1>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="bg-white rounded-2xl shadow-sm p-5 space-y-4">

          <div>
            <label className="block text-xs font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>
              Jugador *
            </label>
            <select required value={form.player_id} onChange={e => set('player_id', e.target.value)} className={input}>
              <option value="">— Seleccionar jugador —</option>
              {players.map(p => (
                <option key={p.id} value={p.id}>
                  {p.nickname ? `${p.nickname} (${p.name})` : p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>
                Mes *
              </label>
              <input
                type="month"
                required
                value={form.month}
                onChange={e => set('month', e.target.value)}
                className={input}
              />
            </div>
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>
                Monto (UYU) *
              </label>
              <input
                type="number"
                required
                min="0"
                value={form.amount}
                onChange={e => set('amount', e.target.value)}
                className={input}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>
              Tipo de pago
            </label>
            <select value={form.payment_type} onChange={e => set('payment_type', e.target.value)} className={input}>
              {paymentTypes.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>

          {form.payment_type === 'partido' && (
            <div>
              <label className="block text-xs font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>
                Rival
              </label>
              <input value={form.rival} onChange={e => set('rival', e.target.value)} className={input} placeholder="Ej: Atlético Sur" />
            </div>
          )}

          <div>
            <label className="block text-xs font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5" style={{ fontFamily: HL }}>
              Notas (opcional)
            </label>
            <textarea
              value={form.notes}
              onChange={e => set('notes', e.target.value)}
              rows={2}
              className={`${input} resize-none`}
              placeholder="Observaciones..."
            />
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => set('paid', !form.paid)}
              className={`relative w-11 h-6 rounded-full transition-colors ${form.paid ? 'bg-[#006a37]' : 'bg-[#eeeeee]'}`}
            >
              <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${form.paid ? 'translate-x-5' : ''}`} />
            </button>
            <span className="text-sm font-bold text-[#1a1c1c]" style={{ fontFamily: HL }}>
              {form.paid ? 'Marcado como pagado' : 'Pendiente de pago'}
            </span>
          </div>
        </div>

        {error && (
          <div className="bg-[#ffdad6] border border-[#ba1a1a]/20 rounded-lg px-4 py-3 text-[#ba1a1a] text-sm">{error}</div>
        )}

        <div className="flex gap-3 pb-8">
          <Link href="/pagos"
            className="flex-1 text-center py-2.5 rounded-xl border border-[#eeeeee] text-[#5f5e5e] hover:text-[#1a1c1c] transition-colors text-sm font-bold"
            style={{ fontFamily: HL }}>
            Cancelar
          </Link>
          <button type="submit" disabled={saving}
            className="flex-1 flex items-center justify-center gap-2 bg-[#006a37] hover:bg-[#008647] disabled:bg-[#eeeeee] text-white font-black py-2.5 rounded-xl transition-colors text-sm"
            style={{ fontFamily: HL }}>
            <Save size={16} />
            {saving ? 'Guardando...' : 'Registrar pago'}
          </button>
        </div>
      </form>
    </div>
  )
}
