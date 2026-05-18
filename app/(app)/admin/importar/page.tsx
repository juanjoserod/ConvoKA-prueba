'use client'

import { useState } from 'react'
import { Upload, Users, RefreshCw, CheckCircle2, XCircle } from 'lucide-react'

const HL = "Space Grotesk, sans-serif"
type Tab = 'jugadores' | 'ligapro'

export default function ImportarPage() {
  const [tab, setTab] = useState<Tab>('jugadores')
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<Record<string, unknown> | null>(null)
  const [syncMatchResult, setSyncMatchResult] = useState<Record<string, unknown> | null>(null)
  const [syncAperturaResult, setSyncAperturaResult] = useState<Record<string, unknown> | null>(null)
  const [syncPlayersResult, setSyncPlayersResult] = useState<Record<string, unknown> | null>(null)
  const [syncingMatches, setSyncingMatches] = useState(false)
  const [syncingApertura, setSyncingApertura] = useState(false)
  const [syncingPlayers, setSyncingPlayers] = useState(false)

  async function handleImport() {
    setLoading(true)
    setResult(null)
    try {
      const res = await fetch('/api/import-players', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      setResult(await res.json())
    } catch {
      setResult({ error: 'Error de conexión' })
    } finally {
      setLoading(false)
    }
  }

  async function handleSyncMatches() {
    setSyncingMatches(true)
    setSyncMatchResult(null)
    try {
      const res = await fetch('/api/sync-ligapro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tournamentId: 485, tournamentName: 'Copa de Verano' }),
      })
      setSyncMatchResult(await res.json())
    } catch {
      setSyncMatchResult({ error: 'Error de conexión' })
    } finally {
      setSyncingMatches(false)
    }
  }

  async function handleSyncApertura() {
    setSyncingApertura(true)
    setSyncAperturaResult(null)
    try {
      const res = await fetch('/api/sync-ligapro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tournamentId: 504, tournamentName: 'Apertura' }),
      })
      setSyncAperturaResult(await res.json())
    } catch {
      setSyncAperturaResult({ error: 'Error de conexión' })
    } finally {
      setSyncingApertura(false)
    }
  }

  async function handleSyncPlayers() {
    setSyncingPlayers(true)
    setSyncPlayersResult(null)
    try {
      const res = await fetch('/api/sync-players', { method: 'POST' })
      setSyncPlayersResult(await res.json())
    } catch {
      setSyncPlayersResult({ error: 'Error de conexión' })
    } finally {
      setSyncingPlayers(false)
    }
  }

  return (
    <div className="space-y-6 max-w-2xl pb-8">
      <div>
        <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#006a37]" style={{ fontFamily: HL }}>
          Admin
        </span>
        <h1 className="text-4xl font-black tracking-tighter text-[#1a1c1c] mt-1" style={{ fontFamily: HL }}>
          Importar datos
        </h1>
        <p className="text-[#5f5e5e] text-sm mt-1">Cargá jugadores o sincronizá con Liga PRO</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[#eeeeee]">
        {([['jugadores', 'Jugadores desde WhatsApp', Users], ['ligapro', 'Liga PRO', RefreshCw]] as const).map(([id, label, Icon]) => (
          <button key={id} onClick={() => setTab(id)}
            className={`pb-3 px-1 text-sm font-black border-b-2 transition-colors flex items-center gap-1.5 ${
              tab === id
                ? 'border-[#006a37] text-[#006a37]'
                : 'border-transparent text-[#5f5e5e] hover:text-[#1a1c1c]'
            }`}
            style={{ fontFamily: HL }}
          >
            <Icon size={14} />{label}
          </button>
        ))}
      </div>

      {/* ── Tab: Jugadores desde WhatsApp ── */}
      {tab === 'jugadores' && (
        <div className="space-y-4">
          <div className="bg-[#f9f9f9] border border-[#eeeeee] rounded-xl p-4 text-sm text-[#5f5e5e]">
            <p className="font-black text-[#1a1c1c] mb-1" style={{ fontFamily: HL }}>¿Cómo funciona?</p>
            <p>Pegá los mensajes de WhatsApp. El parser detecta: nombre, posición, dorsal, fecha de nac., mutualista, teléfono, contacto de emergencia, email y más.</p>
            <p className="mt-2 text-xs text-[#9e9e9e]">Separá jugadores con una línea en blanco si pegás varios a la vez.</p>
          </div>

          <textarea value={text} onChange={e => setText(e.target.value)} rows={12}
            className="w-full bg-[#f3f3f3] border border-[#eeeeee] rounded-xl px-4 py-3 text-[#1a1c1c] text-sm placeholder-[#9e9e9e] focus:outline-none focus:border-[#006a37] resize-none font-mono transition-colors"
            placeholder="Pegá acá los mensajes de WhatsApp con los datos de los jugadores..." />

          <button onClick={handleImport} disabled={loading || !text.trim()}
            className="flex items-center gap-2 bg-[#006a37] hover:bg-[#008647] disabled:bg-[#eeeeee] disabled:text-[#9e9e9e] disabled:cursor-not-allowed text-white font-black py-2.5 px-5 rounded-xl transition-colors text-sm"
            style={{ fontFamily: HL }}>
            <Upload size={16} />
            {loading ? 'Procesando...' : 'Importar jugadores'}
          </button>

          {result && <ResultBox data={result} />}
        </div>
      )}

      {/* ── Tab: Liga PRO ── */}
      {tab === 'ligapro' && (
        <div className="space-y-5">

          {/* Sync jugadores */}
          <div className="bg-white border border-[#eeeeee] rounded-2xl p-5 shadow-sm space-y-4">
            <div>
              <h2 className="font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>Importar plantel desde Liga PRO</h2>
              <p className="text-sm text-[#5f5e5e] mt-1">
                Importa los jugadores registrados en Liga PRO para el equipo configurado en <code>LIGAPRO_TEAM_ID</code>.
                Los que ya existen se actualizan con dorsal y posición.
              </p>
            </div>
            <button onClick={handleSyncPlayers} disabled={syncingPlayers}
              className="flex items-center gap-2 bg-[#006a37] hover:bg-[#008647] disabled:bg-[#eeeeee] disabled:text-[#9e9e9e] text-white font-black py-2.5 px-5 rounded-xl transition-colors text-sm"
              style={{ fontFamily: HL }}>
              <Users size={16} className={syncingPlayers ? 'animate-pulse' : ''} />
              {syncingPlayers ? 'Importando jugadores...' : 'Importar plantel'}
            </button>
            {syncPlayersResult && <ResultBox data={syncPlayersResult} />}
          </div>

          {/* Sync partidos — Copa de Verano */}
          <div className="bg-white border border-[#eeeeee] rounded-2xl p-5 shadow-sm space-y-4">
            <div>
              <h2 className="font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>Sincronizar partidos — Copa de Verano</h2>
              <p className="text-sm text-[#5f5e5e] mt-1">
                Sincroniza los partidos del torneo 485 desde Liga PRO.
                Detecta resultado, rival, cancha y local/visitante.
              </p>
            </div>
            <button onClick={handleSyncMatches} disabled={syncingMatches}
              className="flex items-center gap-2 bg-[#1a6eb5] hover:bg-[#1558a0] disabled:bg-[#eeeeee] disabled:text-[#9e9e9e] text-white font-black py-2.5 px-5 rounded-xl transition-colors text-sm"
              style={{ fontFamily: HL }}>
              <RefreshCw size={16} className={syncingMatches ? 'animate-spin' : ''} />
              {syncingMatches ? 'Sincronizando...' : 'Sincronizar partidos'}
            </button>
            {syncMatchResult && <ResultBox data={syncMatchResult} />}
          </div>

          {/* Sync partidos — Apertura */}
          <div className="bg-white border border-[#eeeeee] rounded-2xl p-5 shadow-sm space-y-4">
            <div>
              <h2 className="font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>Sincronizar partidos — Apertura</h2>
              <p className="text-sm text-[#5f5e5e] mt-1">
                Sincroniza los partidos del torneo 504 desde Liga PRO.
                Detecta resultado, rival, cancha y local/visitante.
              </p>
            </div>
            <button onClick={handleSyncApertura} disabled={syncingApertura}
              className="flex items-center gap-2 bg-[#1a6eb5] hover:bg-[#1558a0] disabled:bg-[#eeeeee] disabled:text-[#9e9e9e] text-white font-black py-2.5 px-5 rounded-xl transition-colors text-sm"
              style={{ fontFamily: HL }}>
              <RefreshCw size={16} className={syncingApertura ? 'animate-spin' : ''} />
              {syncingApertura ? 'Sincronizando...' : 'Sincronizar partidos'}
            </button>
            {syncAperturaResult && <ResultBox data={syncAperturaResult} />}
          </div>

        </div>
      )}
    </div>
  )
}

function ResultBox({ data }: { data: Record<string, unknown> }) {
  const isError = !!data.error
  return (
    <div className={`rounded-xl p-4 border ${isError ? 'bg-[#ffdad6] border-[#ba1a1a]/20' : 'bg-[#87faaa]/20 border-[#006a37]/20'}`}>
      <p className="font-black text-[#1a1c1c] mb-2" style={{ fontFamily: HL }}>
        {data.message as string || data.error as string}
      </p>
      {Array.isArray(data.results) && (
        <div className="space-y-1 mt-2 max-h-48 overflow-y-auto">
          {(data.results as Array<{ name: string; status: string; error?: string; dorsal?: number; position?: string }>).map((r, i) => (
            <div key={i} className="flex items-center gap-2 text-sm">
              {r.status === 'created' || r.status === 'synced'
                ? <CheckCircle2 size={13} className="text-[#006a37] shrink-0" />
                : r.status === 'updated'
                ? <CheckCircle2 size={13} className="text-[#1a6eb5] shrink-0" />
                : <XCircle size={13} className="text-[#ba1a1a] shrink-0" />
              }
              <span className="text-[#1a1c1c]">{r.name}</span>
              {r.dorsal && <span className="text-[#5f5e5e] text-xs">#{r.dorsal}</span>}
              {r.position && <span className="text-[#5f5e5e] text-xs">{r.position}</span>}
              {r.error && <span className="text-[#ba1a1a] text-xs">— {r.error}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
