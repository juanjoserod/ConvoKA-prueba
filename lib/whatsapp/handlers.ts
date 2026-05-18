import { createClient } from '@supabase/supabase-js'
import { randomBytes } from 'crypto'
import { Intent } from './parser'
import { parsePlayer, splitPlayers } from '@/lib/player-parser'

// ── LigaPro constants (duplicated here to avoid server-only imports) ──────────
const LIGAPRO_API     = 'https://api.ligapro.uy/api'
const TOURNAMENT_ID   = 485
const CLUB_NAME = process.env.CLUB_NAME ?? 'Mi Club'
const FETCH_TIMEOUT   = 12_000

function adminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

export async function handleIntent(intent: Intent): Promise<string> {
  const db = adminClient()

  switch (intent.type) {

    case 'player_import': {
      const blocks = splitPlayers(intent.text)
      const results: Array<{ name: string; status: string; error?: string }> = []

      for (const block of blocks) {
        const player = parsePlayer(block)
        if (!player.name) {
          results.push({ name: '(sin nombre)', status: 'error', error: 'No se encontró nombre' })
          continue
        }

        const email = player.email
          || `${player.name.toLowerCase().replace(/\s+/g, '.').replace(/[^a-z0-9.]/g, '')}.${Date.now()}@miclub.temp`

        const { data: authData, error: authError } = await db.auth.admin.createUser({
          email,
          password: randomBytes(24).toString('base64url') + 'Aa1!',
          email_confirm: true,
          user_metadata: { name: player.name },
        })

        if (authError || !authData?.user) {
          results.push({ name: player.name, status: 'error', error: authError?.message })
          continue
        }

        const profileData: Record<string, unknown> = { name: player.name, role: 'jugador' }
        for (const f of ['phone', 'dorsal', 'position', 'height_cm', 'birth_date', 'mutualista', 'emergency_contact', 'notes']) {
          if ((player as Record<string, unknown>)[f] !== undefined) profileData[f] = (player as Record<string, unknown>)[f]
        }

        const { error: profileError } = await db.from('profiles').update(profileData).eq('id', authData.user.id)
        results.push({ name: player.name, status: profileError ? 'error' : 'created', error: profileError?.message })
      }

      const created = results.filter(r => r.status === 'created').length
      const errors = results.filter(r => r.status === 'error').length
      const lines = results.map(r => `${r.status === 'created' ? '✅' : '❌'} ${r.name}${r.error ? ` — ${r.error}` : ''}`)
      return `*Importación de jugadores*\n${lines.join('\n')}\n\n${created} importado${created !== 1 ? 's' : ''}${errors > 0 ? `, ${errors} con error` : ''}`
    }

    case 'payment': {
      const { data: players } = await db.from('profiles').select('id, name, nickname').eq('role', 'jugador')
      const needle = intent.player_name.toLowerCase()
      const player = players?.find(p =>
        p.name.toLowerCase().includes(needle) ||
        (p.nickname && p.nickname.toLowerCase().includes(needle))
      )

      if (!player) return `❌ No encontré al jugador *"${intent.player_name}"*.\nVerificá el nombre o apodo.`

      const { error } = await db.from('payments').insert({
        player_id: player.id,
        month: intent.month,
        amount: intent.amount || 400,
        paid: intent.paid,
        payment_type: intent.payment_type || 'cuota_mensual',
      })

      if (error) return `❌ Error al registrar pago: ${error.message}`

      const estado = intent.paid ? '✅ Pagado' : '⏳ Pendiente'
      return `*Pago registrado*\n👤 ${player.name}\n📅 ${intent.month}\n💰 $${intent.amount || 400}\n${estado}`
    }

    case 'match_result': {
      const { data: match } = await db
        .from('matches')
        .select('id, opponent, date')
        .eq('result', 'pendiente')
        .ilike('opponent', `%${intent.opponent}%`)
        .order('date', { ascending: true })
        .limit(1)
        .single()

      if (!match) {
        const { data: next } = await db
          .from('matches')
          .select('id, opponent, date')
          .eq('result', 'pendiente')
          .order('date', { ascending: true })
          .limit(1)
          .single()

        const suggestion = next ? `\n¿Querías decir vs *${next.opponent}*?` : ''
        return `❌ No encontré un partido pendiente vs *"${intent.opponent}"*.${suggestion}`
      }

      const result = intent.goals_for > intent.goals_against ? 'ganado'
        : intent.goals_for < intent.goals_against ? 'perdido'
        : 'empate'

      const { error } = await db.from('matches').update({
        result,
        goals_for: intent.goals_for,
        goals_against: intent.goals_against,
      }).eq('id', match.id)

      if (error) return `❌ Error: ${error.message}`

      const emoji = result === 'ganado' ? '🎉' : result === 'perdido' ? '😓' : '🤝'
      return `*Resultado registrado* ${emoji}\nvs ${match.opponent}\n⚽ ${intent.goals_for} - ${intent.goals_against}\n${result === 'ganado' ? 'Victoria' : result === 'perdido' ? 'Derrota' : 'Empate'}`
    }

    case 'match_players': {
      let matchQuery = db
        .from('matches')
        .select('id, opponent, date, result')
        .order('date', { ascending: false })
        .limit(1)

      if (intent.match_opponent) {
        matchQuery = db
          .from('matches')
          .select('id, opponent, date, result')
          .ilike('opponent', `%${intent.match_opponent}%`)
          .order('date', { ascending: false })
          .limit(1)
      }

      const { data: match } = await matchQuery.single()

      if (!match) {
        const target = intent.match_opponent ? ` vs *${intent.match_opponent}*` : ''
        return `❌ No encontré ningún partido${target} en la base de datos.`
      }

      const { data: allPlayers } = await db
        .from('profiles')
        .select('id, name, nickname')
        .eq('role', 'jugador')

      if (!allPlayers?.length) return '❌ No hay jugadores en el plantel.'

      const found: { id: string; name: string }[] = []
      const notFound: string[] = []
      const seenIds = new Set<string>()

      for (const rawName of intent.player_names) {
        const cleanName = rawName.replace(/^\d+[\.\)]\s*/, '').trim()
        const needle = cleanName.toLowerCase()
        if (!needle || needle.length < 2) continue

        const player =
          allPlayers.find(p => p.name.toLowerCase() === needle) ||
          allPlayers.find(p => p.nickname?.toLowerCase() === needle) ||
          allPlayers.find(p => p.name.toLowerCase().includes(needle) || needle.includes(p.name.toLowerCase())) ||
          allPlayers.find(p => p.nickname && (p.nickname.toLowerCase().includes(needle) || needle.includes(p.nickname.toLowerCase())))

        if (player && !seenIds.has(player.id)) {
          seenIds.add(player.id)
          found.push({ id: player.id, name: player.name })
        } else if (!player) {
          notFound.push(cleanName)
        }
      }

      if (!found.length) return '❌ No reconocí ningún jugador. Verificá que los nombres/apodos coincidan con los del plantel.'

      await db.from('match_stats').delete().eq('match_id', match.id)
      await db.from('match_stats').insert(
        found.map(p => ({ match_id: match.id, player_id: p.id, played: true, goals: 0, assists: 0, yellow_cards: 0, red_cards: 0 }))
      )

      const month = new Date().toISOString().slice(0, 7)
      for (const p of found) {
        const { data: existing } = await db
          .from('payments')
          .select('id')
          .eq('player_id', p.id)
          .eq('month', month)
          .maybeSingle()
        if (!existing) {
          await db.from('payments').insert({
            player_id: p.id, month, amount: 400, paid: false,
          })
        }
      }

      const lines = [
        ...found.map(p => `✅ ${p.name}`),
        ...notFound.map(n => `❓ ${n} (no encontrado)`),
      ]

      const fecha = new Date(match.date + 'T12:00:00').toLocaleDateString('es-UY', { day: 'numeric', month: 'long' })
      return `*Partido vs ${match.opponent}* (${fecha})\n\n${lines.join('\n')}\n\n*${found.length} jugadores* registrados en stats y cuota ${month}.${notFound.length ? `\n\n⚠️ No encontré: ${notFound.join(', ')}` : ''}`
    }

    case 'query': {
      const q = intent.question.toLowerCase()

      if (q.includes('próximo') || q.includes('siguiente') || q.includes('cuando') || q.includes('partido')) {
        const { data: match } = await db
          .from('matches')
          .select('date, opponent, time, venue')
          .eq('result', 'pendiente')
          .order('date', { ascending: true })
          .limit(1)
          .single()

        if (!match) return '📅 No hay próximos partidos programados.'
        const fecha = new Date(match.date + 'T12:00:00').toLocaleDateString('es-UY', { weekday: 'long', day: 'numeric', month: 'long' })
        return `*Próximo partido* ⚽\nvs *${match.opponent}*\n📅 ${fecha}${match.time ? `\n🕐 ${match.time}hs` : ''}${match.venue ? `\n📍 ${match.venue}` : ''}`
      }

      if (q.includes('jugador') || q.includes('plantel')) {
        const { count } = await db.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'jugador')
        return `👥 Hay *${count ?? 0} jugadores* en el plantel.`
      }

      if (q.includes('pago') || q.includes('cuota') || q.includes('pendiente')) {
        const month = new Date().toISOString().slice(0, 7)
        const wantsDetail = q.includes('detalle') || q.includes('quien') || q.includes('quién') || q.includes('moroso') || q.includes('deudor')

        if (wantsDetail) {
          const { data: payments, error } = await db
            .from('payments')
            .select('amount, player:profiles(name, nickname)')
            .eq('month', month)
            .eq('paid', false)

          if (error) return `❌ Error al consultar pagos pendientes: ${error.message}`
          if (!payments?.length) return '✅ No hay pagos pendientes este mes.'

          const lines = payments.map((payment) => {
            const player = Array.isArray(payment.player) ? payment.player[0] : payment.player
            const name = player?.name ?? 'Jugador sin nombre'
            const nick = player?.nickname ? ` (${player.nickname})` : ''
            return `• ${name}${nick} — $${payment.amount}`
          })

          return `💰 *Pagos pendientes de este mes* (${payments.length})\n\n${lines.join('\n')}`
        }

        const { count } = await db.from('payments').select('*', { count: 'exact', head: true }).eq('month', month).eq('paid', false)
        return `💰 Este mes hay *${count ?? 0} pagos pendientes*.`
      }

      if (q.includes('resultado') || q.includes('último') || q.includes('ultimos')) {
        const { data: matches } = await db
          .from('matches')
          .select('date, opponent, goals_for, goals_against, result')
          .neq('result', 'pendiente')
          .order('date', { ascending: false })
          .limit(5)

        if (!matches?.length) return '📊 No hay resultados registrados aún.'
        const lines = matches.map(m => {
          const emoji = m.result === 'ganado' ? '✅' : m.result === 'perdido' ? '❌' : '🤝'
          return `${emoji} vs ${m.opponent}: *${m.goals_for}-${m.goals_against}*`
        })
        return `*Últimos resultados* 📊\n\n${lines.join('\n')}`
      }

      return `No entendí la consulta.\nEnviá *ayuda* para ver los comandos disponibles.`
    }

    case 'gallery_import': {
      // Extract album ID from URL
      const albumId = intent.url.match(/\/galeria\/album\/(\d+)/)?.[1]
      if (!albumId) return '❌ URL de álbum inválida. Usá: ligapro.uy/galeria/album/XXXXX'

      try {
        // 1. Fetch album metadata
        const ctrl1 = new AbortController()
        const t1 = setTimeout(() => ctrl1.abort(), FETCH_TIMEOUT)
        let albumRes: Response
        try {
          albumRes = await fetch(`https://api.ligapro.uy/api/galleries/game/${albumId}`, {
            signal: ctrl1.signal,
            headers: { 'Referer': 'https://www.ligapro.uy/', 'User-Agent': 'Mozilla/5.0' },
          })
        } finally { clearTimeout(t1) }

        if (!albumRes.ok) return `❌ LigaPro devolvió HTTP ${albumRes.status}. Verificá el ID del álbum.`

        const album = await albumRes.json() as { data?: { game?: { local_team_name: string; visiting_team_name: string; local_team_result: number|null; visiting_team_result: number|null }; images?: Array<{ url: string; title: string }> } }
        const images = album?.data?.images ?? []
        if (images.length === 0) return '❌ El álbum no tiene fotos o no existe.'

        const game = album.data?.game
        const toImport = images.slice(0, 150)

        // 2. Try to match to an existing match in DB
        let match_id: string | null = null
        if (game) {
          const teams = [game.local_team_name, game.visiting_team_name].map(n =>
            n.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
          )
          const clubSlug = CLUB_NAME.toLowerCase().replace(/\s+/g, '')
          const opponentName = teams.find(t => !t.includes(clubSlug)) ?? teams[0]
          const { data: matches } = await db.from('matches').select('id, opponent').order('date', { ascending: false }).limit(50)
          const found = matches?.find(m => {
            const norm = m.opponent.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
            return norm.includes(opponentName) || opponentName.includes(norm)
          })
          match_id = found?.id ?? null
        }

        // 3. Download and re-upload each image
        let imported = 0
        let errors = 0
        const rows: { url: string; caption: string|null; category: string; match_id: string|null }[] = []

        for (const img of toImport) {
          try {
            const ctrl2 = new AbortController()
            const t2 = setTimeout(() => ctrl2.abort(), FETCH_TIMEOUT)
            let imgRes: Response
            try {
              imgRes = await fetch(img.url, { signal: ctrl2.signal, headers: { 'Referer': 'https://www.ligapro.uy/' } })
            } finally { clearTimeout(t2) }

            if (!imgRes.ok) { errors++; continue }

            const ct  = imgRes.headers.get('content-type') ?? 'image/jpeg'
            const ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg'
            const path = `ligapro/${Date.now()}_${randomBytes(6).toString('hex')}.${ext}`
            const buf = await imgRes.arrayBuffer()

            const { error: uploadErr } = await db.storage.from('gallery').upload(path, buf, { contentType: ct, upsert: false })
            if (uploadErr) { errors++; continue }

            const { data: { publicUrl } } = db.storage.from('gallery').getPublicUrl(path)
            rows.push({ url: publicUrl, caption: img.title || null, category: 'partido', match_id })
            imported++
          } catch { errors++ }
        }

        if (rows.length === 0) return `❌ No se pudo descargar ninguna imagen (${errors} errores).`

        const { error: dbErr } = await db.from('photos').insert(rows)
        if (dbErr) return `❌ Error al guardar fotos: ${dbErr.message}`

        const matchInfo = game ? `${game.local_team_name} ${game.local_team_result ?? '?'}-${game.visiting_team_result ?? '?'} ${game.visiting_team_name}` : `Álbum ${albumId}`
        return `📸 *Galería importada*\n✅ ${imported} fotos${errors ? ` (${errors} con error)` : ''}\n📌 ${matchInfo}\n${match_id ? '_Asociadas al partido correspondiente._' : '_Sin partido asociado — se pueden vincular en la web._'}`
      } catch (e) {
        return `❌ Error al importar: ${e instanceof Error ? e.message : String(e)}`
      }
    }

    case 'standings': {
      try {
        const ctrl = new AbortController()
        const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT)
        let res: Response
        try {
          res = await fetch(`${LIGAPRO_API}/tournaments/${TOURNAMENT_ID}/positions`, {
            signal: ctrl.signal,
            headers: { 'Accept': 'application/json', 'Referer': 'https://www.ligapro.uy/', 'User-Agent': 'Mozilla/5.0' },
          })
        } finally { clearTimeout(timer) }

        if (!res.ok) return `❌ LigaPro devolvió HTTP ${res.status}`

        const raw = await res.json() as { data: Array<{ name: string; positions: Array<{ name: string; pts: number; pj: number; pg: number; pe: number; pp: number }> }> }
        const groups = raw?.data ?? []

        let clubGroup: typeof groups[0] | undefined
        for (const g of groups) {
          if (g.positions?.some(p => p.name === CLUB_NAME)) {
            clubGroup = g
            break
          }
        }

        if (!clubGroup) return '📊 Mi Club no aparece en la tabla esta temporada.'

        const lines = clubGroup.positions.slice(0, 8).map((p, i) => {
          const marker = p.name === CLUB_NAME ? '► ' : '  '
          return `${marker}${i + 1}. ${p.name.slice(0, 15).padEnd(16)} ${String(p.pts).padStart(2)}pts PJ:${p.pj}`
        })
        return `*Tabla — ${clubGroup.name}* 📊\n\`\`\`\n${lines.join('\n')}\n\`\`\``
      } catch (e) {
        return `❌ Error al obtener tabla: ${e instanceof Error ? e.message : String(e)}`
      }
    }

    case 'player_list': {
      const { data: players } = await db
        .from('profiles')
        .select('name, nickname, position, dorsal')
        .eq('role', 'jugador')
        .order('name')

      if (!players?.length) return '👥 No hay jugadores en el plantel.'

      const lines = players.map(p => {
        const d = p.dorsal ? `#${p.dorsal} ` : ''
        const pos = p.position ? ` (${p.position.slice(0, 3).toUpperCase()})` : ''
        const nick = p.nickname ? ` "${p.nickname}"` : ''
        return `${d}${p.name}${nick}${pos}`
      })
      return `*Plantel — ${players.length} jugadores* 👥\n\n${lines.join('\n')}`
    }

    case 'player_delete': {
      const { data: players } = await db.from('profiles').select('id, name, nickname').eq('role', 'jugador')
      const needle = intent.player_name.toLowerCase()
      const player = players?.find(p =>
        p.name.toLowerCase().includes(needle) ||
        (p.nickname && p.nickname.toLowerCase().includes(needle))
      )

      if (!player) return `❌ No encontré al jugador *"${intent.player_name}"* en el plantel.`

      // Soft-delete: change role to 'inactivo' to preserve history
      const { error } = await db.from('profiles').update({ role: 'inactivo' }).eq('id', player.id)
      if (error) return `❌ Error al dar de baja: ${error.message}`

      return `✅ *${player.name}* dado de baja del plantel.\n_Sus estadísticas e historial se conservan._`
    }

    case 'match_add': {
      const { data: season } = await db
        .from('seasons')
        .select('id')
        .eq('active', true)
        .single()

      if (!season) return '❌ No hay temporada activa. Activá una temporada primero.'

      const { error } = await db.from('matches').insert({
        season_id: season.id,
        opponent: intent.opponent,
        date: intent.date,
        time: intent.time ?? null,
        venue: intent.venue ?? null,
        home_away: intent.home_away,
        result: 'pendiente',
      })

      if (error) return `❌ Error al agregar partido: ${error.message}`

      const fecha = new Date(intent.date + 'T12:00:00').toLocaleDateString('es-UY', { weekday: 'long', day: 'numeric', month: 'long' })
      return `✅ *Partido agregado*\nvs *${intent.opponent}*\n📅 ${fecha}${intent.time ? `\n🕐 ${intent.time}hs` : ''}${intent.venue ? `\n📍 ${intent.venue}` : ''}\n🏠 ${intent.home_away === 'local' ? 'Local' : 'Visitante'}`
    }

    case 'sync_ligapro': {
      try {
        // Get active season
        const { data: season } = await db.from('seasons').select('id').eq('active', true).single()
        if (!season) return '❌ No hay temporada activa.'

        // Fetch groupweeks
        const gwRes = await fetch(`${LIGAPRO_API}/tournaments/${TOURNAMENT_ID}/groupweeks`, {
          headers: { 'Referer': 'https://www.ligapro.uy/', 'User-Agent': 'Mozilla/5.0' },
        })
        if (!gwRes.ok) return `❌ LigaPro devolvió HTTP ${gwRes.status}`

        const gwData = await gwRes.json() as { data: Array<{ id: number; name: string }> }
        let synced = 0
        let errors = 0

        for (const gw of gwData.data) {
          const gamesRes = await fetch(
            `${LIGAPRO_API}/tournaments/${TOURNAMENT_ID}/games?filter[groupweek][0]=${gw.id}`,
            { headers: { 'Referer': 'https://www.ligapro.uy/', 'User-Agent': 'Mozilla/5.0' } }
          )
          if (!gamesRes.ok) continue

          const gamesData = await gamesRes.json() as { data: Array<{ local_team_name: string; visiting_team_name: string; local_team_result: number|null; visiting_team_result: number|null; date: string; hour: string; stadium: string }> }
          const ourGames = gamesData.data.filter(g => g.local_team_name === CLUB_NAME || g.visiting_team_name === CLUB_NAME)

          for (const game of ourGames) {
            const isLocal = game.local_team_name === CLUB_NAME
            const [d, m, y] = game.date.split('/')
            const date = `${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`
            const goalsFor = isLocal ? game.local_team_result : game.visiting_team_result
            const goalsAgainst = isLocal ? game.visiting_team_result : game.local_team_result
            const result = (goalsFor === null || goalsAgainst === null) ? 'pendiente'
              : goalsFor > goalsAgainst ? 'ganado'
              : goalsFor < goalsAgainst ? 'perdido'
              : 'empate'

            const { error } = await db.from('matches').upsert({
              season_id: season.id,
              date,
              time: game.hour !== '00:00' ? game.hour : null,
              venue: game.stadium,
              opponent: isLocal ? game.visiting_team_name : game.local_team_name,
              home_away: isLocal ? 'local' : 'visitante',
              goals_for: goalsFor,
              goals_against: goalsAgainst,
              result,
              notes: gw.name,
            }, { onConflict: 'date,opponent', ignoreDuplicates: false })

            if (error) errors++
            else synced++
          }
        }

        return `🔄 *LigaPro sincronizado*\n✅ ${synced} partidos actualizados${errors ? `\n⚠️ ${errors} errores` : ''}`
      } catch (e) {
        return `❌ Error al sincronizar: ${e instanceof Error ? e.message : String(e)}`
      }
    }

    case 'stats_add': {
      const { data: allPlayers } = await db
        .from('profiles')
        .select('id, name, nickname')
        .eq('role', 'jugador')

      if (!allPlayers?.length) return '❌ No hay jugadores en el plantel.'

      const needle = intent.player_name.toLowerCase()
      const player =
        allPlayers.find(p => p.name.toLowerCase() === needle) ||
        allPlayers.find(p => p.nickname?.toLowerCase() === needle) ||
        allPlayers.find(p => p.name.toLowerCase().includes(needle) || needle.includes(p.name.toLowerCase())) ||
        allPlayers.find(p => p.nickname && (p.nickname.toLowerCase().includes(needle) || needle.includes(p.nickname.toLowerCase())))

      if (!player) return `❌ No encontré al jugador *"${intent.player_name}"*.`

      // Find the target match
      let matchQuery = db.from('matches').select('id, opponent, date').order('date', { ascending: false }).limit(1)
      if (intent.match_opponent) {
        matchQuery = db.from('matches').select('id, opponent, date').ilike('opponent', `%${intent.match_opponent}%`).order('date', { ascending: false }).limit(1)
      }
      const { data: match } = await matchQuery.single()
      if (!match) return '❌ No encontré el partido.'

      // Upsert stats
      const { data: existing } = await db
        .from('match_stats')
        .select('id, goals, assists')
        .eq('match_id', match.id)
        .eq('player_id', player.id)
        .maybeSingle()

      if (existing) {
        const newGoals   = (existing.goals   ?? 0) + (intent.goals   ?? 0)
        const newAssists = (existing.assists ?? 0) + (intent.assists ?? 0)
        const { error } = await db.from('match_stats').update({ goals: newGoals, assists: newAssists }).eq('id', existing.id)
        if (error) return `❌ Error: ${error.message}`
      } else {
        const { error } = await db.from('match_stats').insert({
          match_id:  match.id,
          player_id: player.id,
          played:    true,
          goals:     intent.goals   ?? 0,
          assists:   intent.assists ?? 0,
          yellow_cards: 0,
          red_cards: 0,
        })
        if (error) return `❌ Error: ${error.message}`
      }

      const parts: string[] = []
      if (intent.goals)   parts.push(`${intent.goals} gol${intent.goals !== 1 ? 'es' : ''}`)
      if (intent.assists) parts.push(`${intent.assists} asistencia${intent.assists !== 1 ? 's' : ''}`)
      return `✅ *${player.name}* — ${parts.join(' y ')} registrado${parts.length > 1 ? 's' : ''} en el partido vs *${match.opponent}*`
    }

    case 'help':
      return `🏆 *Mi Club Bot — Comandos*

Podés escribirle bastante natural. Ejemplos:
• \`¿Cuándo jugamos?\`
• \`Agendá partido vs Nacional el martes a las 20 en el Parque\`
• \`Tuqui pagó abril $400\`
• \`Dio de baja a García\`

*⚽ Partido*
• \`Ganamos 2-1 a Atlético Sur\` — registrar resultado
• \`Jugaron Tuqui, García y López\` — registrar plantel
• \`El Tuqui metió 2 goles y dio 1 asistencia\` — agregar stats

*📅 Calendario*
• \`Partido vs Nacional el 15/4 a las 20:00 de local\` — agregar partido
• \`sincronizar ligapro\` — actualizar desde LigaPro

*📸 Galería*
• \`Importar galería https://ligapro.uy/galeria/album/XXXX\`
• Mandá una *foto* directamente → se guarda en galería

*👥 Jugadores*
• \`lista de jugadores\` — ver plantel
• Pegá los datos del formulario de LigaPro para importar
• \`Eliminar a García\` — dar de baja (conserva historial)

*💰 Pagos*
• \`El Tuqui pagó la cuota de marzo\`
• \`Pago pendiente Rodríguez abril\`
• \`¿Quién debe cuota?\` — lista nombres pendientes

*📊 Consultas*
• \`tabla\` / \`posiciones\` — clasificación LigaPro
• \`próximo partido\` · \`/jugadores\` · \`pagos pendientes\`
• \`últimos resultados\`

_Solo admins autorizados pueden usar este bot._`

    default:
      return `No entendí el mensaje. Enviá *ayuda* para ver los comandos disponibles. 🤖`
  }
}
