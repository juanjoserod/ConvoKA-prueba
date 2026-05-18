import { createClient } from '@supabase/supabase-js'
import { randomBytes } from 'crypto'
import { NextResponse } from 'next/server'
import { parseIntent } from '@/lib/whatsapp/parser'
import { handleIntent } from '@/lib/whatsapp/handlers'
import { sendTelegramMessage } from '@/lib/telegram/sender'

interface TelegramPhotoSize {
  file_id: string
  file_unique_id: string
  width: number
  height: number
  file_size?: number
}

interface TelegramUpdate {
  message?: {
    chat: { id: number }
    from?: { id: number; first_name?: string }
    text?: string
    photo?: TelegramPhotoSize[]
    caption?: string
  }
}

function adminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

/**
 * Download a photo from Telegram and save it to Supabase Storage + photos table.
 * Returns a human-readable reply string.
 */
async function handleTelegramPhoto(
  photos: TelegramPhotoSize[],
  caption: string | undefined,
): Promise<string> {
  // Pick the largest size
  const best = photos.reduce((a, b) => (b.file_size ?? 0) > (a.file_size ?? 0) ? b : a)

  const token   = process.env.TELEGRAM_BOT_TOKEN ?? ''
  const baseUrl = `https://api.telegram.org/bot${token}`

  // 1. Get file path from Telegram
  const fileRes = await fetch(`${baseUrl}/getFile?file_id=${best.file_id}`)
  if (!fileRes.ok) return '❌ No pude obtener el archivo de Telegram.'
  const fileData = await fileRes.json() as { ok: boolean; result?: { file_path?: string } }
  const filePath = fileData.result?.file_path
  if (!filePath) return '❌ Telegram no devolvió la ruta del archivo.'

  // 2. Download the file
  const downloadRes = await fetch(`https://api.telegram.org/file/bot${token}/${filePath}`)
  if (!downloadRes.ok) return '❌ No pude descargar la foto de Telegram.'

  const buffer = await downloadRes.arrayBuffer()
  const ext    = filePath.split('.').pop() ?? 'jpg'
  const path   = `${Date.now()}_${randomBytes(8).toString('hex')}.${ext}`
  const mime   = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
    : ext === 'png' ? 'image/png'
    : ext === 'webp' ? 'image/webp'
    : 'image/jpeg'

  // 3. Upload to Supabase Storage
  const db = adminClient()
  const { error: uploadError } = await db.storage
    .from('gallery')
    .upload(path, buffer, { contentType: mime, upsert: false })

  if (uploadError) return `❌ Error al subir la foto: ${uploadError.message}`

  const { data: { publicUrl } } = db.storage.from('gallery').getPublicUrl(path)

  // 4. Find most recent pending match to auto-associate (optional)
  const { data: match } = await db
    .from('matches')
    .select('id, opponent')
    .eq('result', 'pendiente')
    .order('date', { ascending: false })
    .limit(1)
    .maybeSingle()

  // 5. Save to photos table
  const { error: dbError } = await db.from('photos').insert({
    url:      publicUrl,
    caption:  caption ?? null,
    category: 'partido',
    match_id: match?.id ?? null,
  })

  if (dbError) return `❌ Foto subida pero error al guardar en la base de datos: ${dbError.message}`

  const matchInfo = match ? `\n📌 Asociada al partido vs *${match.opponent}*` : ''
  return `📸 *Foto guardada en la galería*${matchInfo}${caption ? `\n💬 ${caption}` : ''}\n\n_Podés verla en la sección Galería de la web._`
}

function isAdminAllowed(userId: number): boolean {
  const allowed = (process.env.TELEGRAM_ADMIN_IDS ?? '').split(',').map(s => s.trim()).filter(Boolean)
  return allowed.includes(String(userId))
}

export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET
  if (secret) {
    const incoming = request.headers.get('x-telegram-bot-api-secret-token')
    if (incoming !== secret) return new Response('Forbidden', { status: 403 })
  }

  try {
    const body: TelegramUpdate = await request.json()
    const message = body.message
    if (!message || !message.from) return NextResponse.json({ ok: true })

    const chatId = message.chat.id
    const userId = message.from.id

    if (!isAdminAllowed(userId)) {
      await sendTelegramMessage(chatId, '⛔ No tenés permisos para usar este bot.')
      return NextResponse.json({ ok: true })
    }

    // ── Photo message ──────────────────────────────────────────────────────
    if (message.photo && message.photo.length > 0) {
      const reply = await handleTelegramPhoto(message.photo, message.caption)
      await sendTelegramMessage(chatId, reply)
      return NextResponse.json({ ok: true })
    }

    // ── Text message ───────────────────────────────────────────────────────
    if (!message.text) return NextResponse.json({ ok: true })
    const text = message.text.trim()

    // parseIntent handles local natural-language patterns first, then Claude fallback.
    const intent = await parseIntent(text)

    const reply = await handleIntent(intent)
    await sendTelegramMessage(chatId, reply)
  } catch {
    // Siempre 200 a Telegram
  }

  return NextResponse.json({ ok: true })
}
