'use client'

import { useRouter } from 'next/navigation'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'

export default function DeletePlayerButton({ playerId }: { playerId: string }) {
  const router = useRouter()
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  async function handleDelete() {
    const confirmed = window.confirm('¿Eliminar este jugador? También se borrará su acceso.')
    if (!confirmed) return

    setDeleting(true)
    setError('')

    const res = await fetch(`/api/players/${playerId}`, { method: 'DELETE' })
    const data = await res.json().catch(() => null)
    setDeleting(false)

    if (!res.ok || data?.error) {
      setError(data?.error ?? 'No se pudo eliminar el jugador')
      return
    }

    router.push('/jugadores')
    router.refresh()
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        onClick={handleDelete}
        disabled={deleting}
        className="flex items-center gap-1.5 text-xs bg-red-950/40 hover:bg-red-950/70 text-red-300 px-3 py-1.5 rounded-lg transition-colors border border-red-800 disabled:opacity-50"
      >
        <Trash2 size={12} />
        {deleting ? 'Eliminando' : 'Eliminar'}
      </button>
      {error && <p className="text-[11px] text-red-400 max-w-[180px] text-right">{error}</p>}
    </div>
  )
}
