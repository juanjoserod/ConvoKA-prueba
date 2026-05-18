'use client'

import { useState } from 'react'
import { X, Camera } from 'lucide-react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'

type DetectedPhoto = {
  id: string
  url: string
  caption: string | null
  match: { date: string; opponent: string } | null
}

export default function PlayerPhotos({ photos }: { photos: DetectedPhoto[] }) {
  const [lightboxPhoto, setLightboxPhoto] = useState<DetectedPhoto | null>(null)

  return (
    <>
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Camera size={16} className="text-[#006a37]" />
          <h2 className="font-semibold text-white">Mis fotos</h2>
          {photos.length > 0 && (
            <span className="text-xs text-gray-500 ml-1">({photos.length})</span>
          )}
        </div>

        {photos.length === 0 ? (
          <p className="text-gray-500 text-sm text-center py-4">Sin fotos detectadas aún</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {photos.map(photo => (
              <button
                key={photo.id}
                type="button"
                onClick={() => setLightboxPhoto(photo)}
                className="group relative aspect-square rounded-lg overflow-hidden bg-gray-800 focus:outline-none focus:ring-2 focus:ring-[#006a37]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.url}
                  alt={photo.caption ?? 'Foto'}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                {/* Caption overlay */}
                {(photo.caption || photo.match) && (
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                    {photo.match && (
                      <p className="text-[#87faaa] text-[10px] font-black uppercase tracking-wide leading-tight">
                        vs {photo.match.opponent}
                      </p>
                    )}
                    {photo.match && (
                      <p className="text-white/60 text-[9px] leading-tight">
                        {format(new Date(photo.match.date), 'd MMM yyyy', { locale: es })}
                      </p>
                    )}
                    {photo.caption && !photo.match && (
                      <p className="text-white text-[10px] font-bold leading-tight line-clamp-2">
                        {photo.caption}
                      </p>
                    )}
                  </div>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Lightbox */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            className="absolute top-4 right-4 bg-white/10 hover:bg-white/20 text-white rounded-full p-2 transition-colors"
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>

          {/* Stop propagation on the image so clicking it doesn't close the lightbox */}
          <div
            className="max-w-3xl w-full flex flex-col items-center gap-3"
            onClick={e => e.stopPropagation()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxPhoto.url}
              alt={lightboxPhoto.caption ?? 'Foto'}
              className="max-h-[80vh] w-auto rounded-lg object-contain shadow-2xl"
            />
            {(lightboxPhoto.match || lightboxPhoto.caption) && (
              <div className="text-center">
                {lightboxPhoto.match && (
                  <p className="text-[#87faaa] font-black text-sm uppercase tracking-wide">
                    vs {lightboxPhoto.match.opponent}
                    <span className="text-white/50 font-normal normal-case tracking-normal ml-2">
                      · {format(new Date(lightboxPhoto.match.date), 'd MMM yyyy', { locale: es })}
                    </span>
                  </p>
                )}
                {lightboxPhoto.caption && (
                  <p className="text-white/70 text-sm mt-1">{lightboxPhoto.caption}</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
