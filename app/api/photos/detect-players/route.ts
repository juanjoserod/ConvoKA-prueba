import { NextResponse } from 'next/server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { requireAdmin, internalError, isUUID } from '@/lib/security'
import Anthropic from '@anthropic-ai/sdk'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

// Models to try in order (first available wins)
const VISION_MODELS = [
  'claude-3-5-haiku-20241022',
  'claude-3-haiku-20240307',
  'claude-3-5-sonnet-20241022',
]

const CLUB_UNIFORM_GUIDE = `
Identify ONLY players from the home club.

The club usually wears one of these kits:
1. Main outfield kit: defined by CLUB_KIT_DESCRIPTION in your environment config.
2. Goalkeeper kit: defined by CLUB_GK_KIT_DESCRIPTION in your environment config.

Ignore:
- Rival players, even if their numbers are clear.
- Referees, spectators, watermarks, advertising, ball markings, league logos, and sponsor logos.
- Numbers that are not printed on a home-club shirt or short.
- Numbers on players whose kit does not match one of the two home-club kits above.
`.trim()

function createAdminClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}

function parseDetectedNumbers(rawText: string, allowedNumbers: number[]): number[] {
  const allowed = new Set(allowedNumbers)
  const text = rawText
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim()

  let candidates: unknown[] = []

  try {
    const parsed = JSON.parse(text) as unknown
    if (Array.isArray(parsed)) {
      candidates = parsed
    } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { numbers?: unknown[] }).numbers)) {
      candidates = (parsed as { numbers: unknown[] }).numbers
    }
  } catch {
    if (text.toLowerCase() !== 'none') {
      candidates = text.match(/\b\d{1,2}\b/g) ?? []
    }
  }

  return [...new Set(
    candidates
      .map(value => typeof value === 'number' ? value : parseInt(String(value).trim(), 10))
      .filter(n => !isNaN(n) && n >= 1 && n <= 99)
      .filter(n => allowed.size === 0 || allowed.has(n))
  )].sort((a, b) => a - b)
}

async function detectJerseyNumbers(imageUrl: string, allowedNumbers: number[]): Promise<number[]> {
  let lastError: unknown
  const allowedText = allowedNumbers.length > 0
    ? `Valid the club registered jersey numbers are: ${allowedNumbers.join(', ')}. Return ONLY numbers from this list.`
    : 'No registered jersey number list is available, so return only numbers that are very clearly printed on the club kits.'

  for (const model of VISION_MODELS) {
    try {
      const response = await anthropic.messages.create({
        model,
        max_tokens: 300,
        messages: [{
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'url', url: imageUrl }
            },
            {
              type: 'text',
              text: `${CLUB_UNIFORM_GUIDE}

Task:
- Read visible shirt or shorts numbers ONLY on the club players.
- Prefer shorts numbers when the shirt number is not visible.
- If a number appears on a rival kit, ignore it.
- If the kit identity is uncertain, ignore that number.
- ${allowedText}

Reply with ONLY compact JSON in this exact shape:
{"numbers":[23,72]}

If no the club number is visible, reply:
{"numbers":[]}`
            }
          ]
          }]
        })

      const text = response.content[0].type === 'text' ? response.content[0].text.trim() : ''
      if (!text) return []
      return parseDetectedNumbers(text, allowedNumbers)
    } catch (err) {
      console.error(`[detect-jersey] model ${model} failed:`, err)
      lastError = err
    }
  }

  console.error('[detect-jersey] all models failed:', lastError)
  return []
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export async function POST(request: Request) {
  try {
    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Cuerpo de solicitud inválido' }, { status: 400 })
    }

    const b = body as Record<string, unknown>

    const supabase = await createServerClient()
    const adminClient = createAdminClient()

    // ── Resolve which photo IDs to process ─────────────────────────────────────

    let photoIds: string[] = []

    if (Array.isArray(b.photo_ids) && b.photo_ids.length > 0) {
      // Specific photo IDs provided
      photoIds = (b.photo_ids as unknown[]).filter(isUUID) as string[]
      if (photoIds.length === 0) {
        return NextResponse.json({ error: 'photo_ids inválidos' }, { status: 400 })
      }
    } else if (typeof b.match_id === 'string' && isUUID(b.match_id)) {
      // All photos from a specific match
      const { data: matchPhotos, error } = await supabase
        .from('photos')
        .select('id')
        .eq('match_id', b.match_id)
      if (error) return internalError(error)
      photoIds = (matchPhotos ?? []).map(p => p.id)
    } else if (b.all === true) {
      // All photos that haven't been processed yet
      const { data: allPhotos, error } = await supabase
        .from('photos')
        .select('id')
      if (error) return internalError(error)

      const allIds = (allPhotos ?? []).map(p => p.id)

      // Find already-processed photo IDs
      const { data: processed, error: procError } = await supabase
        .from('photo_players')
        .select('photo_id')
      if (procError) return internalError(procError)

      const processedSet = new Set((processed ?? []).map(r => r.photo_id))
      photoIds = allIds.filter(id => !processedSet.has(id))
    } else {
      return NextResponse.json(
        { error: 'Debe proveer photo_ids, match_id o all: true' },
        { status: 400 }
      )
    }

    if (photoIds.length === 0) {
      return NextResponse.json({ processed: 0, associations_found: 0, details: [] })
    }

    // ── Fetch photo URLs ────────────────────────────────────────────────────────

    const { data: photos, error: photosError } = await supabase
      .from('photos')
      .select('id, url')
      .in('id', photoIds)
    if (photosError) return internalError(photosError)

    // ── Fetch all players with a dorsal ────────────────────────────────────────

    const { data: players, error: playersError } = await supabase
      .from('profiles')
      .select('id, dorsal, name, nickname')
      .eq('role', 'jugador')
      .not('dorsal', 'is', null)
    if (playersError) return internalError(playersError)

    // Build a dorsal → player_id map
    const dorsalMap = new Map<number, string>()
    for (const p of players ?? []) {
      if (p.dorsal != null) dorsalMap.set(p.dorsal, p.id)
    }
    const allowedNumbers = [...dorsalMap.keys()].sort((a, b) => a - b)

    // ── Process each photo ─────────────────────────────────────────────────────

    let totalAssociations = 0
    const details: { photo_id: string; detected: number[]; matched: number }[] = []

    for (let i = 0; i < photos!.length; i++) {
      const photo = photos![i]

      if (i > 0) {
        // 500 ms delay between Claude API calls to avoid rate limiting
        await sleep(500)
      }

      let detectedNumbers: number[] = []
      try {
        detectedNumbers = await detectJerseyNumbers(photo.url, allowedNumbers)
      } catch (err) {
        console.error(`[detect-players] Claude API error for photo ${photo.id}:`, err)
        // On error, mark as processed with no associations so we don't retry endlessly
        detectedNumbers = []
      }

      // Match detected numbers to players
      const associations: { photo_id: string; player_id: string; detected_dorsal: number; detection_method?: string }[] = []
      for (const num of detectedNumbers) {
        const playerId = dorsalMap.get(num)
        if (playerId) {
          associations.push({ photo_id: photo.id, player_id: playerId, detected_dorsal: num, detection_method: 'dorsal' })
        }
      }

      // Insert associations (use upsert to be safe, ignore duplicates)
      if (associations.length > 0) {
        let { error: insertError } = await adminClient
          .from('photo_players')
          .upsert(associations, { onConflict: 'photo_id,player_id' })
        if (insertError && insertError.message.includes('detection_method')) {
          const fallback = await adminClient
            .from('photo_players')
            .upsert(
              associations.map((association) => ({
                photo_id: association.photo_id,
                player_id: association.player_id,
                detected_dorsal: association.detected_dorsal,
              })),
              { onConflict: 'photo_id,player_id' },
            )
          insertError = fallback.error
        }
        if (insertError) {
          console.error(`[detect-players] Insert error for photo ${photo.id}:`, insertError)
        } else {
          totalAssociations += associations.length
        }
      } else {
        // Insert a sentinel row with null player_id isn't possible due to FK.
        // Instead, to mark the photo as "processed with no detections", we rely on
        // the calling code passing only unprocessed IDs. Nothing to insert here.
      }

      details.push({
        photo_id: photo.id,
        detected: detectedNumbers,
        matched: associations.length,
      })
    }

    return NextResponse.json({
      processed: photos!.length,
      associations_found: totalAssociations,
      details,
    })
  } catch (err) {
    return internalError(err)
  }
}
