'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Plus, Pencil, Trash2 } from 'lucide-react'

const HL = "Space Grotesk, sans-serif"

interface NewsItem {
  id: string
  title: string
  content: string | null
  badge: string | null
  image_url: string | null
  published_at: string
}

export default function AdminNoticiasPage() {
  const [news, setNews] = useState<NewsItem[]>([])
  const [loading, setLoading] = useState(true)
  const [deleting, setDeleting] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/news')
      .then(r => r.json())
      .then(data => {
        setNews(Array.isArray(data) ? data : [])
        setLoading(false)
      })
  }, [])

  async function handleDelete(id: string) {
    if (!confirm('¿Eliminar esta noticia?')) return
    setDeleting(id)
    await fetch(`/api/news/${id}`, { method: 'DELETE' })
    setNews(prev => prev.filter(n => n.id !== id))
    setDeleting(null)
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-end justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#006a37]" style={{ fontFamily: HL }}>
            Admin
          </span>
          <h1 className="text-4xl font-black tracking-tighter text-[#1a1c1c] mt-1" style={{ fontFamily: HL }}>
            Noticias
          </h1>
        </div>
        <Link
          href="/admin/noticias/nueva"
          className="flex items-center gap-2 bg-[#006a37] text-white font-black text-sm px-4 py-2.5 rounded-xl hover:bg-[#008647] transition-colors"
          style={{ fontFamily: HL }}
        >
          <Plus size={16} />
          Nueva noticia
        </Link>
      </div>

      {loading ? (
        <div className="text-[#5f5e5e] py-12 text-center text-sm">Cargando...</div>
      ) : news.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm p-12 text-center">
          <p className="font-black text-[#1a1c1c] mb-2" style={{ fontFamily: HL }}>Sin noticias</p>
          <p className="text-sm text-[#5f5e5e]">Creá la primera noticia para el club</p>
        </div>
      ) : (
        <div className="space-y-3">
          {news.map(item => (
            <div key={item.id} className="bg-white rounded-2xl shadow-sm p-5 flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1.5">
                  {item.badge && (
                    <span className="bg-[#f3f3f3] text-[#1a1c1c] text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded" style={{ fontFamily: HL }}>
                      {item.badge}
                    </span>
                  )}
                  <span className="text-[10px] text-[#5f5e5e] uppercase tracking-wider font-bold" style={{ fontFamily: HL }}>
                    {new Date(item.published_at).toLocaleDateString('es-UY', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </span>
                </div>
                <p className="font-black text-sm text-[#1a1c1c] truncate" style={{ fontFamily: HL }}>{item.title}</p>
                {item.content && (
                  <p className="text-xs text-[#5f5e5e] mt-1 line-clamp-2">{item.content}</p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href={`/admin/noticias/${item.id}/editar`}
                  className="p-2 rounded-lg bg-[#f3f3f3] text-[#5f5e5e] hover:bg-[#006a37] hover:text-white transition-colors"
                >
                  <Pencil size={15} />
                </Link>
                <button
                  onClick={() => handleDelete(item.id)}
                  disabled={deleting === item.id}
                  className="p-2 rounded-lg bg-[#ffdad6] text-[#ba1a1a] hover:bg-[#ba1a1a] hover:text-white transition-colors disabled:opacity-50"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
