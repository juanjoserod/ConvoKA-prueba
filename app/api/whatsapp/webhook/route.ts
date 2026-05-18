import { createHmac, timingSafeEqual } from 'crypto'
import { NextResponse } from 'next/server'
import { parseIntent } from '@/lib/whatsapp/parser'
import { handleIntent } from '@/lib/whatsapp/handlers'
import { sendWhatsAppMessage } from '@/lib/whatsapp/sender'

// GET: Meta webhook verification
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const mode      = searchParams.get('hub.mode')
  const token     = searchParams.get('hub.verify_token')
  const challenge = searchParams.get('hub.challenge')

  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new Response(challenge, { status: 200 })
  }
  return new Response('Forbidden', { status: 403 })
}

// POST: Receive messages from Meta
export async function POST(request: Request) {
  // Validate HMAC signature sent by Meta
  const appSecret = process.env.WHATSAPP_APP_SECRET
  const rawBody = await request.text()

  if (appSecret) {
    const signature = request.headers.get('x-hub-signature-256') ?? ''
    const expected = 'sha256=' + createHmac('sha256', appSecret).update(rawBody).digest('hex')
    try {
      const sigBuf = Buffer.from(signature)
      const expBuf = Buffer.from(expected)
      if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
        return new Response('Forbidden', { status: 403 })
      }
    } catch {
      return new Response('Forbidden', { status: 403 })
    }
  }

  try {
    const body = JSON.parse(rawBody)

    const messages = body?.entry?.[0]?.changes?.[0]?.value?.messages
    if (!messages?.length) return NextResponse.json({ status: 'ok' })

    const msg = messages[0]
    if (msg.type !== 'text') return NextResponse.json({ status: 'ok' })

    const from: string = msg.from
    const text: string = msg.text?.body ?? ''
    if (!text.trim()) return NextResponse.json({ status: 'ok' })

    // Security: only authorized admin numbers can use the bot
    const adminNumbers = (process.env.WHATSAPP_ADMIN_NUMBERS ?? '')
      .split(',').map(n => n.trim()).filter(Boolean)

    if (adminNumbers.length > 0 && !adminNumbers.includes(from)) {
      await sendWhatsAppMessage(from, '❌ No tenés permisos para usar este bot.')
      return NextResponse.json({ status: 'ok' })
    }

    const intent = await parseIntent(text)
    const reply  = await handleIntent(intent)
    await sendWhatsAppMessage(from, reply)

    return NextResponse.json({ status: 'ok' })
  } catch {
    return NextResponse.json({ status: 'ok' }) // Always 200 to Meta
  }
}
