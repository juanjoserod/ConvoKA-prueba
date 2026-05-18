// Shared player parsing utilities used by both the import API and the WhatsApp bot

export function extract(text: string, patterns: string[]): string | null {
  const lines = text.split('\n')
  for (const line of lines) {
    const clean = line.replace(/^[•\-\*]\s*/, '').trim()
    for (const pattern of patterns) {
      const regex = new RegExp(`^${pattern}\\s*[:：]\\s*(.+)`, 'i')
      const match = clean.match(regex)
      if (match) return match[1].trim()
    }
  }
  return null
}

export function parseDate(raw: string): string | null {
  const slash = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/)
  if (slash) return `${slash[3]}-${slash[2].padStart(2, '0')}-${slash[1].padStart(2, '0')}`
  return null
}

export function parseHeight(raw: string): number | null {
  const clean = raw.replace(',', '.').replace(/[cm\s]/gi, '')
  const num = parseFloat(clean)
  if (isNaN(num)) return null
  return num < 3 ? Math.round(num * 100) : Math.round(num)
}

export function parsePosition(raw: string): string | null {
  const map: Record<string, string> = {
    arquero: 'Arquero', portero: 'Arquero', goalkeeper: 'Arquero',
    defensa: 'Defensa', defensor: 'Defensa', central: 'Defensa', lateral: 'Defensa',
    mediocampista: 'Mediocampista', medio: 'Mediocampista', volante: 'Mediocampista', centrocampista: 'Mediocampista',
    delantero: 'Delantero', atacante: 'Delantero', goleador: 'Delantero', '9': 'Delantero',
  }
  const key = raw.toLowerCase().trim()
  return map[key] ?? (Object.keys(map).find(k => key.includes(k)) ? map[Object.keys(map).find(k => key.includes(k))!] : null)
}

export function splitPlayers(text: string): string[] {
  const blocks = text.split(/\n{2,}/)
  const validBlocks = blocks.filter(b => b.trim().length > 20)
  return validBlocks.length > 0 ? validBlocks : [text]
}

export function parsePlayer(block: string) {
  const name = extract(block, ['nombre y apellido(?: completo)?', 'nombre completo', 'nombre', 'jugador'])
  const email = extract(block, ['email', 'correo', 'mail'])
  const phone = extract(block, ['tel[eé]fono(?: de contacto)?', 'celular', 'móvil', 'contacto'])
  const dorsalRaw = extract(block, ['n[uú]mero de casaca(?: que utilizará durante la competencia)?', 'casaca', 'dorsal', 'camiseta', 'número'])
  const positionRaw = extract(block, ['posici[oó]n', 'puesto'])
  const heightRaw = extract(block, ['altura', 'estatura', 'talla'])
  const birthRaw = extract(block, ['fecha de nacimiento', 'nacimiento', 'fecha nac'])
  const mutualista = extract(block, ['mutualista', 'salud', 'cobertura m[eé]dica', 'emergencia m[oó]vil'])
  const emergency = extract(block, ['contacto de emergencia', 'emergencia', 'contacto familiar'])
  const ci = extract(block, ['c[eé]dula(?: de identidad)?', 'ci', 'documento'])

  return {
    name,
    email: email || undefined,
    phone: phone || undefined,
    dorsal: dorsalRaw ? parseInt(dorsalRaw) : undefined,
    position: positionRaw ? parsePosition(positionRaw) : undefined,
    height_cm: heightRaw ? parseHeight(heightRaw) : undefined,
    birth_date: birthRaw ? parseDate(birthRaw) : undefined,
    mutualista: mutualista || undefined,
    emergency_contact: emergency || undefined,
    notes: ci ? `CI: ${ci}` : undefined,
  }
}
