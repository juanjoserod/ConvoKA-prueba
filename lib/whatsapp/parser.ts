import Anthropic from '@anthropic-ai/sdk'

export type Intent =
  | { type: 'player_import'; text: string }
  | { type: 'payment'; player_name: string; month: string; amount: number; paid: boolean; payment_type: string }
  | { type: 'match_result'; opponent: string; goals_for: number; goals_against: number }
  | { type: 'match_players'; player_names: string[]; match_opponent?: string }
  | { type: 'query'; question: string }
  | { type: 'gallery_import'; url: string }
  | { type: 'standings' }
  | { type: 'player_list' }
  | { type: 'player_delete'; player_name: string }
  | { type: 'match_add'; opponent: string; date: string; time?: string; venue?: string; home_away: 'local' | 'visitante' }
  | { type: 'sync_ligapro' }
  | { type: 'stats_add'; player_name: string; match_opponent?: string; goals?: number; assists?: number }
  | { type: 'help' }
  | { type: 'unknown'; text: string }

const client = new Anthropic()

// Models to try in order — falls back if the first is unavailable
const MODELS = ['claude-haiku-4-5-20251001', 'claude-3-5-haiku-20241022', 'claude-3-haiku-20240307']
const DEFAULT_MONTHLY_FEE = 400
const VALID_INTENT_TYPES = [
  'player_import', 'payment', 'match_result', 'match_players', 'query',
  'gallery_import', 'standings', 'player_list', 'player_delete',
  'match_add', 'sync_ligapro', 'stats_add', 'help', 'unknown',
]

const MONTHS: Record<string, number> = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  setiembre: 9,
  septiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
}

const WEEKDAYS: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  miércoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
  sábado: 6,
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[¿?¡!]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function stripTelegramCommand(text: string): string {
  return text.replace(/^\/([a-z_]+)(?:@\w+)?/i, '$1').trim()
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function toDateString(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function currentMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`
}

function parseMonth(text: string): string | null {
  const normalized = normalizeText(text)
  const explicit = normalized.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])\b/)
  if (explicit) return `${explicit[1]}-${pad2(Number(explicit[2]))}`

  const slashMonth = normalized.match(/\b(0?[1-9]|1[0-2])\/(20\d{2})\b/)
  if (slashMonth) return `${slashMonth[2]}-${pad2(Number(slashMonth[1]))}`

  const now = new Date()
  for (const [name, month] of Object.entries(MONTHS)) {
    if (normalized.includes(name)) {
      return `${now.getFullYear()}-${pad2(month)}`
    }
  }

  if (/\b(este mes|mes actual|actual)\b/.test(normalized)) return currentMonth()
  if (/\b(mes pasado|el mes pasado)\b/.test(normalized)) {
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    return `${prev.getFullYear()}-${pad2(prev.getMonth() + 1)}`
  }

  return null
}

function parseDate(text: string): string | null {
  const normalized = normalizeText(text)
  const now = new Date()

  if (/\b(hoy)\b/.test(normalized)) return toDateString(now)
  if (/\b(pasado manana|pasado mañana)\b/.test(normalized)) {
    const date = new Date(now)
    date.setDate(date.getDate() + 2)
    return toDateString(date)
  }
  if (/\b(manana|mañana)\b/.test(normalized)) {
    const date = new Date(now)
    date.setDate(date.getDate() + 1)
    return toDateString(date)
  }

  const numeric = normalized.match(/\b([0-3]?\d)[-/]([01]?\d)(?:[-/](20\d{2}|\d{2}))?\b/)
  if (numeric) {
    const day = Number(numeric[1])
    const month = Number(numeric[2])
    const yearRaw = numeric[3]
    const year = yearRaw ? (yearRaw.length === 2 ? 2000 + Number(yearRaw) : Number(yearRaw)) : now.getFullYear()
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) return `${year}-${pad2(month)}-${pad2(day)}`
  }

  const named = normalized.match(/\b([0-3]?\d)\s*(?:de\s*)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|setiembre|septiembre|octubre|noviembre|diciembre)\b/)
  if (named) {
    const day = Number(named[1])
    const month = MONTHS[named[2]]
    if (day >= 1 && day <= 31 && month) return `${now.getFullYear()}-${pad2(month)}-${pad2(day)}`
  }

  for (const [weekday, index] of Object.entries(WEEKDAYS)) {
    if (new RegExp(`\\b${weekday}\\b`).test(normalized)) {
      const date = new Date(now)
      const delta = (index - date.getDay() + 7) % 7 || 7
      date.setDate(date.getDate() + delta)
      return toDateString(date)
    }
  }

  return null
}

function parseTime(text: string): string | undefined {
  const normalized = normalizeText(text)
  const match = normalized.match(/\b(?:a las\s*)?([0-2]?\d)(?::|\.|h| hs| horas)([0-5]\d)?\b/)
    ?? normalized.match(/\b([0-2]?\d)\s*(?:y|:)\s*([0-5]\d)\b/)
    ?? normalized.match(/\ba las\s+([0-2]?\d)\b/)
  if (!match) return undefined

  const hours = Number(match[1])
  const minutes = match[2] ? Number(match[2]) : 0
  if (hours > 23 || minutes > 59) return undefined
  return `${pad2(hours)}:${pad2(minutes)}`
}

function extractOpponent(text: string): string | null {
  const firstLine = text.split('\n').find(line => line.trim().length > 0) ?? text
  const cleaned = firstLine
    .replace(/\b(partido|fecha|jugamos|jugar|agrega|agregá|agenda|agendá|sumá|suma|carga|cargá|resultado|ganamos|perdimos|empatamos)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const match = cleaned.match(/\b(?:vs\.?|versus|contra|con|a)\s+(.+?)(?:\s+(?:el|este|esta|hoy|mañana|manana|pasado|a las|de local|de visitante|local|visitante|en)\b|$)/i)
  const opponent = match?.[1]?.trim().replace(/[.,;:]+$/, '')
  return opponent && opponent.length > 1 ? opponent : null
}

function cleanName(value: string): string {
  return value
    .replace(/^(?:registr[aá]|registro|registrar|agreg[aá]|sum[aá]|carg[aá])(?:\s|$)/i, ' ')
    .replace(/^[-*\d\.\)\s]+/, '')
    .replace(/\b(pago|pagó|pago la cuota|pagó la cuota|cuota|mensualidad|debe|debio|debio|pendiente|abonó|abono|abonado|registro|registrar|registrá|agrega|agregá|sumá|suma|al jugador|a la jugadora|jugador)\b/gi, ' ')
    .replace(/\b(de|del|la|el|por|para|este mes|mes actual|actual)\b/gi, ' ')
    .replace(/\$\s*\d+(?:[.,]\d+)?/g, ' ')
    .replace(/\b\d+(?:[.,]\d+)?\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function cleanPlayerListName(value: string): string {
  return value
    .replace(/^[-*\d\.\)\s]+/, '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+-\s+.*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractAmount(text: string): number {
  const normalized = normalizeText(text)
  const match = normalized.match(/\$\s*(\d+(?:[.,]\d+)?)/) ?? normalized.match(/\b(\d{3,6})(?:\s*(?:pesos|uyu|uruguayos))?\b/)
  if (!match) return DEFAULT_MONTHLY_FEE
  return Math.round(Number(match[1].replace(',', '.'))) || DEFAULT_MONTHLY_FEE
}

function parseCount(value: string | undefined): number {
  if (!value) return 1
  if (/^\d+$/.test(value)) return Number(value)
  const words: Record<string, number> = {
    un: 1,
    una: 1,
    uno: 1,
    dos: 2,
    tres: 3,
    cuatro: 4,
    cinco: 5,
  }
  return words[value] ?? 1
}

function extractPlayerNameForPayment(text: string): string | null {
  const monthNames = Object.keys(MONTHS).join('|')
  const afterMonth = text.match(new RegExp(`\\b(?:${monthNames}|\\d{4}[-/]\\d{1,2}|\\d{1,2}/\\d{4})\\b\\s+(?:de|del|para)\\s+(.+?)(?:\\s+(?:por|en|correspondiente|mes|cuota|\\$)|$)`, 'i'))
  if (afterMonth) {
    const name = cleanName(afterMonth[1])
    if (name) return name
  }

  const beforePaid = text.match(/^(.+?)\s+(?:pag[oó]|abon[oó]|pago|pagu[eé]|transfiri[oó])/i)
  if (beforePaid) {
    const name = cleanName(beforePaid[1])
    if (name) return name
  }

  const paidBy = text.match(new RegExp(`\\b(?:pag[oó]|abon[oó]|pago|pagu[eé])\\s+(.+?)(?:\\s+(?:la cuota|cuota|de|por|${monthNames}|\\$)|$)`, 'i'))
  if (paidBy) {
    const name = cleanName(paidBy[1])
    if (name && !MONTHS[normalizeText(name)]) return name
  }

  const afterOf = text.match(new RegExp(`\\b(?:de|del jugador|para)\\s+(.+?)(?:\\s+(?:de|por|en|correspondiente|mes|cuota|${monthNames}|\\$)|$)`, 'i'))
  if (afterOf) {
    const name = cleanName(afterOf[1])
    if (name) return name
  }

  const pending = text.match(new RegExp(`\\b(?:debe|adeuda|pendiente)\\s+(.+?)(?:\\s+(?:de|por|en|correspondiente|mes|cuota|${monthNames}|\\$)|$)`, 'i'))
  if (pending) {
    const name = cleanName(pending[1])
    if (name) return name
  }

  const fallback = cleanName(text)
  return fallback || null
}

function parsePlayerNamesList(text: string): string[] {
  const lines = text.split('\n').map(line => line.trim()).filter(Boolean)
  const numberedLines = lines.filter(line => /^(?:\d+[\.\)]|[-*])\s+/.test(line))

  if (numberedLines.length >= 2) {
    return numberedLines
      .map(name => cleanPlayerListName(name))
      .filter(name => /^[a-záéíóúüñ'\s-]{2,50}$/i.test(name))
  }

  const withoutIntro = text
    .replace(/^[\s\S]*?:\s*/, '')
    .replace(/\b(registr[aá]|registro|registrar|anot[aá]|carg[aá]|sum[aá]).*?\b(jugadores|plantel)\b.*?(?:\n|$)/i, ' ')
    .replace(/\b(jugaron|jugo|jugó|participaron|vinieron|fueron|plantel|lista|partido|convocados|asistieron|presentes)\b\s*:?\s*/gi, ' ')
    .trim()

  return withoutIntro
    .split(/[\n,;]+|\s+y\s+/i)
    .map(name => cleanPlayerListName(name))
    .filter(name => /^[a-záéíóúüñ'\s-]{2,50}$/i.test(name))
}

function parseMatchPlayersIntent(text: string, normalized: string): Intent | null {
  const names = parsePlayerNamesList(text)
  if (names.length === 0) return null

  const looksLikeMatchPlayers =
    /\b(jugaron|jugo|jugó|participaron|vinieron|convocados|asistieron|presentes|plantel del partido)\b/.test(normalized) ||
    /\b(registra|registrar|registre|registra|registrá|anota|anotá|carga|cargá|suma|sumá).*\b(jugadores|plantel).*\bpartido\b/.test(normalized) ||
    /\b(jugadores|plantel).*\b(partido jugado|partido)\b/.test(normalized)

  const hasNumberedList = text.split('\n').filter(line => /^(?:\s*\d+[\.\)]|\s*[-*])\s+/.test(line)).length >= 2
  if (!looksLikeMatchPlayers && !(hasNumberedList && normalized.includes('partido'))) return null

  return {
    type: 'match_players',
    player_names: names,
    match_opponent: extractOpponent(text) ?? undefined,
  }
}

function parseStatsIntent(text: string, normalized: string): Intent | null {
  if (!/\b(gol|goles|asistencia|asistencias|asistio|asistió)\b/.test(normalized)) return null
  if (/\b(ganamos|perdimos|empatamos|resultado|vs|contra)\b/.test(normalized) && /\b\d+\s*(?:-|a)\s*\d+\b/.test(normalized)) {
    return null
  }

  const goalsMatch = normalized.match(/\b(\d+|un|una|uno|dos|tres|cuatro|cinco)\s+goles?\b/) ?? normalized.match(/\bgol(?:azo)?\s+de\b/)
  const assistsMatch = normalized.match(/\b(\d+|un|una|uno|dos|tres|cuatro|cinco)\s+asistencias?\b/) ?? normalized.match(/\basistio\b|\basistió\b/)
  const goals = goalsMatch ? parseCount(goalsMatch[1]) : undefined
  const assists = assistsMatch ? parseCount(assistsMatch[1]) : undefined

  if (!goals && !assists) return null

  const opponent = extractOpponent(text) ?? undefined
  let playerName: string | null = null

  const beforeVerb = text.match(/^(.+?)\s+(?:hizo|metio|metió|marco|marcó|clavo|clavó|dio|puso|sumo|sumó|asistio|asistió)/i)
  if (beforeVerb) playerName = cleanName(beforeVerb[1])

  if (!playerName) {
    const afterDe = text.match(/\b(?:de|para)\s+(.+?)(?:\s+(?:vs|contra|con|en)\b|$)/i)
    if (afterDe) playerName = cleanName(afterDe[1])
  }

  if (!playerName) return null

  return { type: 'stats_add', player_name: playerName, goals, assists, match_opponent: opponent }
}

function parseMatchResultIntent(text: string, normalized: string): Intent | null {
  const score = normalized.match(/\b(\d{1,2})\s*(?:-|–|a)\s*(\d{1,2})\b/)
  if (!score) return null

  const goalsFor = Number(score[1])
  const goalsAgainst = Number(score[2])
  const opponent = extractOpponent(text)
  if (!opponent) return null

  if (/\b(perdimos|perdido|derrota)\b/.test(normalized) && goalsFor > goalsAgainst) {
    return { type: 'match_result', opponent, goals_for: goalsAgainst, goals_against: goalsFor }
  }

  if (/\b(ganamos|ganado|victoria)\b/.test(normalized) && goalsFor < goalsAgainst) {
    return { type: 'match_result', opponent, goals_for: goalsAgainst, goals_against: goalsFor }
  }

  return { type: 'match_result', opponent, goals_for: goalsFor, goals_against: goalsAgainst }
}

function parsePaymentIntent(text: string, normalized: string): Intent | null {
  const looksLikePayment = /\b(pago|pagó|pagu[eé]|abon[oó]|abono|cuota|mensualidad|debe|adeuda|pendiente|moroso|morosos)\b/.test(normalized)
  if (!looksLikePayment) return null
  if (/\b(pagos pendientes|cuotas pendientes|quien debe|quién debe|morosos)\b/.test(text.toLowerCase())) return null

  const playerName = extractPlayerNameForPayment(text)
  if (!playerName || playerName.length < 2) return null

  const paid = !/\b(debe|adeuda|pendiente|moroso)\b/.test(normalized)
  return {
    type: 'payment',
    player_name: playerName,
    month: parseMonth(text) ?? currentMonth(),
    amount: extractAmount(text),
    paid,
    payment_type: 'cuota_mensual',
  }
}

function parseMatchAddIntent(text: string, normalized: string): Intent | null {
  const looksLikeMatch = /\b(partido|fecha|jugamos|jugar|agenda|agend[aá]|agrega|agreg[aá]|sum[aá]|carga|carg[aá])\b/.test(normalized)
    && /\b(vs|versus|contra|con)\b/.test(normalized)
  if (!looksLikeMatch) return null

  const date = parseDate(text)
  const opponent = extractOpponent(text)
  if (!date || !opponent) return null

  const venueMatch = text.match(/\b(?:en|cancha|estadio)\s+(.+?)(?:\s+(?:de local|de visitante|local|visitante|a las|el)\b|$)/i)
  const venue = venueMatch?.[1]?.trim().replace(/[.,;:]+$/, '')
  const homeAway = /\b(visitante|afuera|de visita)\b/.test(normalized) ? 'visitante' : 'local'

  return {
    type: 'match_add',
    opponent,
    date,
    time: parseTime(text),
    venue: venue || undefined,
    home_away: homeAway,
  }
}

function looksLikePlayerImport(text: string): boolean {
  const normalized = normalizeText(text)
  const fieldMatches = [
    /\bnombre\b/,
    /\bapellido\b/,
    /\bfecha de nacimiento\b|\bnacimiento\b/,
    /\bcedula\b|\bci\b|\bdocumento\b/,
    /\bdorsal\b/,
    /\bposicion\b|\bposición\b/,
    /\bmutualista\b/,
    /\btelefono\b|\bteléfono\b/,
  ].filter(pattern => pattern.test(normalized)).length

  return fieldMatches >= 3 || /\bliga\s*pro\b/.test(normalized) && fieldMatches >= 2
}

export function parseIntentLocally(message: string): Intent | null {
  const rawText = message.trim()
  const command = rawText.match(/^\/([a-z_]+)(?:@\w+)?/i)?.[1]?.toLowerCase()
  if (command) {
    if (['ayuda', 'start', 'help'].includes(command)) return { type: 'help' }
    if (['tabla', 'posiciones'].includes(command)) return { type: 'standings' }
    if (['plantel', 'jugadores'].includes(command)) return { type: 'player_list' }
    if (['pagos'].includes(command)) return { type: 'query', question: 'pagos pendientes' }
    if (['partido'].includes(command)) return { type: 'query', question: 'próximo partido' }
    if (['resultados'].includes(command)) return { type: 'query', question: 'últimos resultados' }
    if (['sync'].includes(command)) return { type: 'sync_ligapro' }
  }

  const text = stripTelegramCommand(rawText)
  const normalized = normalizeText(text)
  const lines = text.split('\n').map(line => line.trim()).filter(Boolean)

  if (!normalized) return null

  if (['ayuda', 'start', 'help', 'comandos', 'que podes hacer', 'qué podés hacer', 'como funciona', 'cómo funciona'].map(normalizeText).includes(normalized)) {
    return { type: 'help' }
  }

  const albumUrl = message.match(/https?:\/\/(?:www\.)?ligapro\.uy\/galeria\/album\/\d+/i)?.[0]
  if (albumUrl) {
    return { type: 'gallery_import', url: albumUrl }
  }

  if (/\b(tabla|posiciones|clasificacion|clasificación|standings|como vamos|cómo vamos)\b/.test(normalized)) {
    return { type: 'standings' }
  }

  if (/\b(sync|sincroniza|sincroniz[aá]|actualiza|actualiz[aá]|liga\s*pro|ligapro)\b/.test(normalized)
    && /\b(partidos|fixture|resultados|datos|sync|sincroniza|actualiza|actualiz[aá])\b/.test(normalized)) {
    return { type: 'sync_ligapro' }
  }

  if (/\b(plantel|lista de jugadores|jugadores del plantel|todos los jugadores|pasame el plantel|ver jugadores)\b/.test(normalized)) {
    return { type: 'player_list' }
  }

  if (/\b(proximo partido|próximo partido|siguiente partido|cuando jugamos|cuándo jugamos|contra quien jugamos|contra quién jugamos|proxima fecha|próxima fecha)\b/.test(text.toLowerCase())) {
    return { type: 'query', question: 'próximo partido' }
  }

  if (/\b(cuantos jugadores|cuántos jugadores|cuantos somos|cantidad de jugadores|total de jugadores)\b/.test(text.toLowerCase())) {
    return { type: 'query', question: 'jugadores' }
  }

  if (/^(quienes|quiénes|quien|quién)$/.test(normalized) ||
      /\b(quienes deben|quiénes deben|quien debe|quién debe|morosos|deudores)\b/.test(text.toLowerCase())) {
    return { type: 'query', question: 'pagos pendientes detalle' }
  }

  if (normalized === 'pagos' || /\b(pagos pendientes|cuotas pendientes|cuotas impagas)\b/.test(text.toLowerCase())) {
    return { type: 'query', question: 'pagos pendientes' }
  }

  if (/\b(ultimo resultado|último resultado|ultimos resultados|últimos resultados|como salimos|cómo salimos|resultado anterior)\b/.test(text.toLowerCase())) {
    return { type: 'query', question: 'últimos resultados' }
  }

  const deleteMatch = text.match(/\b(?:elimina|eliminá|borrar|borra|borrá|dar de baja|da de baja|dio de baja|sacar|sacá)\s+(?:a\s+)?(?:el jugador\s+|la jugadora\s+)?(.+)/i)
  if (deleteMatch) {
    const playerName = cleanName(deleteMatch[1])
    if (playerName) return { type: 'player_delete', player_name: playerName }
  }

  const matchPlayers = parseMatchPlayersIntent(text, normalized)
  if (matchPlayers) return matchPlayers

  const matchAdd = parseMatchAddIntent(text, normalized)
  if (matchAdd) return matchAdd

  const result = parseMatchResultIntent(text, normalized)
  if (result) return result

  const stats = parseStatsIntent(text, normalized)
  if (stats) return stats

  const payment = parsePaymentIntent(text, normalized)
  if (payment) return payment

  if (looksLikePlayerImport(text)) {
    return { type: 'player_import', text: message.trim() }
  }

  if (lines.length >= 3 && lines.every(line => /^[a-záéíóúüñ'\s-]{2,50}$/i.test(line))) {
    return { type: 'match_players', player_names: lines }
  }

  return null
}

function getSystemPrompt(): string {
  const now = new Date()
  const currentDate = toDateString(now)
  const currentMonthValue = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`

  return `Eres el parser de mensajes del Club Deportivo.
Analiza el mensaje del administrador y devuelve SOLO un objeto JSON con el intent detectado.
Fecha actual: ${currentDate}. Mes actual: ${currentMonthValue}. Zona horaria del club: America/Montevideo.

Reglas:
- Interpretá español rioplatense e instrucciones naturales, no solo comandos exactos.
- Si falta el mes en un pago, usá "${currentMonthValue}".
- Si falta el importe de una cuota mensual, usá ${DEFAULT_MONTHLY_FEE}.
- Para fechas relativas como "mañana", "el martes" o "este viernes", resolvé a formato YYYY-MM-DD.
- Para resultados, los goles de el club van en "goals_for".
- Para mensajes ambiguos, devolvé "unknown" y conservá el texto original.

Posibles intents:

1. "player_import" — mensaje con datos de un jugador (nombre, posición, dorsal, fecha nac, etc.)
   → { "type": "player_import", "text": "<mensaje original completo>" }

2. "payment" — registrar un pago o cuota
   → { "type": "payment", "player_name": "nombre o apodo", "month": "YYYY-MM", "amount": 400, "paid": true, "payment_type": "cuota_mensual" }
   Ejemplos: "El Tuqui pagó la cuota de marzo", "Pago pendiente Rodríguez abril"

3. "match_result" — resultado de un partido jugado
   → { "type": "match_result", "opponent": "nombre rival", "goals_for": N, "goals_against": N }
   Ejemplos: "Ganamos 2-1 a Nacional", "Resultado: 3-0 vs Atlético Sur"

4. "match_players" — lista de jugadores que participaron en el último partido
   → { "type": "match_players", "player_names": ["nombre1", "nombre2", ...], "match_opponent": "rival opcional" }

5. "query" — consulta de información
   → { "type": "query", "question": "<pregunta normalizada>" }
   Ejemplos: "próximo partido", "cuántos jugadores hay", "pagos pendientes", "últimos resultados"

6. "gallery_import" — importar fotos de un álbum de LigaPro
   → { "type": "gallery_import", "url": "https://ligapro.uy/galeria/album/XXXXX" }
   Ejemplos: "Importar galería https://ligapro.uy/galeria/album/26729", "fotos del partido https://..."

7. "standings" — ver la tabla de posiciones de LigaPro
   → { "type": "standings" }
   Ejemplos: "tabla", "posiciones", "clasificación", "standings"

8. "player_list" — listar jugadores del plantel con info básica
   → { "type": "player_list" }
   Ejemplos: "lista de jugadores", "plantel completo", "todos los jugadores"

9. "player_delete" — eliminar un jugador del plantel
   → { "type": "player_delete", "player_name": "nombre o apodo" }
   Ejemplos: "Eliminar a Rodríguez", "Borrar jugador García"

10. "match_add" — agregar un partido al calendario
    → { "type": "match_add", "opponent": "nombre rival", "date": "YYYY-MM-DD", "time": "HH:MM", "venue": "cancha", "home_away": "local" | "visitante" }
    Ejemplos: "Partido vs Nacional el 15 de abril en el Parque", "Agregá el partido contra Atlético el martes 16/4 a las 20:00 de local"

11. "sync_ligapro" — sincronizar partidos desde LigaPro
    → { "type": "sync_ligapro" }
    Ejemplos: "sincronizar ligapro", "actualizar partidos", "sync"

12. "stats_add" — agregar goles o asistencias a un jugador en el último partido
    → { "type": "stats_add", "player_name": "nombre", "goals": N, "assists": N, "match_opponent": "rival opcional" }
    Ejemplos: "El Tuqui hizo 2 goles", "García 1 asistencia vs Nacional"

13. "help" — pide ayuda o lista de comandos
    → { "type": "help" }

14. "unknown" — no reconocido
    → { "type": "unknown", "text": "<mensaje>" }

Responde ÚNICAMENTE el JSON, sin markdown ni explicaciones.`
}

function coerceIntent(parsed: Intent, originalMessage: string): Intent {
  if (!VALID_INTENT_TYPES.includes(parsed.type)) {
    return { type: 'unknown', text: originalMessage }
  }

  if (parsed.type === 'payment') {
    return {
      ...parsed,
      month: parsed.month || currentMonth(),
      amount: parsed.amount || DEFAULT_MONTHLY_FEE,
      paid: parsed.paid !== false,
      payment_type: parsed.payment_type || 'cuota_mensual',
    }
  }

  if (parsed.type === 'match_add') {
    return {
      ...parsed,
      home_away: parsed.home_away === 'visitante' ? 'visitante' : 'local',
    }
  }

  return parsed
}

export async function parseIntent(message: string): Promise<Intent> {
  const localIntent = parseIntentLocally(message)
  if (localIntent) return localIntent

  for (const model of MODELS) {
    try {
      const response = await client.messages.create({
        model,
        max_tokens: 400,
        system: getSystemPrompt(),
        messages: [{ role: 'user', content: message }],
      })

      const raw = response.content[0].type === 'text' ? response.content[0].text.trim() : '{}'
      const clean = raw.replace(/^```json?\n?/, '').replace(/\n?```$/, '').trim()
      const parsed = JSON.parse(clean) as Intent

      return coerceIntent(parsed, message)
    } catch (err) {
      console.error(`[parseIntent] model ${model} failed:`, err)
    }
  }

  return { type: 'unknown', text: message }
}
