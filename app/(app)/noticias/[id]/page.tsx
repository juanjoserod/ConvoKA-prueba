import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'

const HL = 'Space Grotesk, sans-serif'

export default async function NoticiaDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  const { data: noticia } = await supabase
    .from('news')
    .select('*')
    .eq('id', id)
    .single()

  if (!noticia) notFound()

  // Fetch 3 other recent news for "Related" section
  const { data: related } = await supabase
    .from('news')
    .select('id, title, badge, image_url, published_at')
    .neq('id', id)
    .order('published_at', { ascending: false })
    .limit(3)

  return (
    <div className="max-w-3xl mx-auto space-y-8 pb-12">

      {/* Back */}
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-2 text-[#5f5e5e] hover:text-[#006a37] transition-colors text-sm font-bold"
        style={{ fontFamily: HL }}
      >
        <ChevronLeft size={16} strokeWidth={2.5} />
        Volver al inicio
      </Link>

      {/* Hero image */}
      {noticia.image_url ? (
        <div className="aspect-video rounded-2xl overflow-hidden bg-[#eeeeee]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={noticia.image_url}
            alt={noticia.title}
            className="w-full h-full object-cover"
          />
        </div>
      ) : (
        <div className="aspect-video rounded-2xl bg-gradient-to-br from-[#006a37] to-[#008647] flex items-center justify-center relative overflow-hidden">
          <div className="absolute -right-12 -bottom-12 w-48 h-48 bg-white/10 rounded-full" />
          <div className="absolute -left-8 -top-8 w-32 h-32 bg-white/5 rounded-full" />
          <span className="text-8xl font-black text-white/10 select-none" style={{ fontFamily: HL }}>ET</span>
        </div>
      )}

      {/* Article header */}
      <div>
        <div className="flex items-center gap-3 mb-3">
          {noticia.badge && (
            <span
              className="bg-[#006a37] text-white text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-full"
              style={{ fontFamily: HL }}
            >
              {noticia.badge}
            </span>
          )}
          <span
            className="text-xs text-[#5f5e5e] uppercase tracking-widest font-bold"
            style={{ fontFamily: HL }}
          >
            {format(new Date(noticia.published_at), "d 'de' MMMM 'de' yyyy", { locale: es })}
          </span>
        </div>

        <h1
          className="text-3xl md:text-4xl font-black tracking-tighter text-[#1a1c1c] leading-tight"
          style={{ fontFamily: HL }}
        >
          {noticia.title}
        </h1>
      </div>

      {/* Divider */}
      <div className="flex items-center gap-4">
        <div className="h-0.5 bg-[#006a37] w-12 rounded-full" />
        <span className="text-[#006a37] font-black text-xs uppercase tracking-[0.2em]" style={{ fontFamily: HL }}>
          Mi Club FC
        </span>
      </div>

      {/* Content */}
      {noticia.content && (
        <div className="prose prose-sm max-w-none text-[#1a1c1c] leading-relaxed">
          {noticia.content.split('\n').map((paragraph: string, i: number) =>
            paragraph.trim() ? (
              <p key={i} className="mb-4 text-base text-[#3a3a3a] leading-relaxed">
                {paragraph}
              </p>
            ) : (
              <div key={i} className="h-2" />
            )
          )}
        </div>
      )}

      {/* Related news */}
      {(related ?? []).length > 0 && (
        <div className="pt-8 border-t border-[#eeeeee]">
          <h2
            className="text-lg font-black uppercase tracking-tight text-[#1a1c1c] mb-5"
            style={{ fontFamily: HL }}
          >
            Más noticias
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(related ?? []).map((n) => (
              <Link
                key={n.id}
                href={`/noticias/${n.id}`}
                className="group bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow"
              >
                {n.image_url ? (
                  <div className="aspect-video overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={n.image_url}
                      alt={n.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                ) : (
                  <div className="aspect-video bg-gradient-to-br from-[#006a37] to-[#008647] flex items-center justify-center">
                    <span className="text-3xl font-black text-white/15" style={{ fontFamily: HL }}>ET</span>
                  </div>
                )}
                <div className="p-4">
                  {n.badge && (
                    <span
                      className="bg-[#f3f3f3] text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded text-[#1a1c1c] inline-block mb-2"
                      style={{ fontFamily: HL }}
                    >
                      {n.badge}
                    </span>
                  )}
                  <p
                    className="font-black text-sm text-[#1a1c1c] leading-tight"
                    style={{ fontFamily: HL }}
                  >
                    {n.title}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

    </div>
  )
}
