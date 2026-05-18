import { createClient as createServerClient } from '@/lib/supabase/server'
import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'

const LIGA_PRO_API = 'https://api.ligapro.uy/api'
const TEAM_ID = parseInt(process.env.LIGAPRO_TEAM_ID ?? '0', 10)

function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

const positionMap: Record<string, string> = {
  portero: 'Arquero',
  arquero: 'Arquero',
  defensa: 'Defensa',
  mediocampo: 'Mediocampista',
  mediocampista: 'Mediocampista',
  delantero: 'Delantero',
  atacante: 'Delantero',
}

export async function POST() {
  try {
    const supabase = await createServerClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
    if (profile?.role !== 'admin') return NextResponse.json({ error: 'Sin permisos' }, { status: 403 })

    const res = await fetch(`${LIGA_PRO_API}/teams/${TEAM_ID}/players`)
    const json = await res.json()
    const players = json?.data?.players ?? []

    if (!players.length) {
      return NextResponse.json({ error: 'No se encontraron jugadores en Liga PRO' }, { status: 400 })
    }

    const adminClient = createAdminClient()
    const results = []

    for (const p of players) {
      const position = positionMap[p.position?.toLowerCase()] ?? null
      const email = `${p.slug}.player@miclub.temp`
      const password = require('crypto').randomBytes(24).toString('base64url') + 'Aa1!'

      // Verificar si ya existe por email o nombre
      const { data: existing } = await adminClient
        .from('profiles')
        .select('id, name')
        .eq('name', p.name)
        .maybeSingle()

      if (existing) {
        // Actualizar dorsal y posición si cambió
        await adminClient.from('profiles').update({
          dorsal: p.number ?? null,
          position: position,
        }).eq('id', existing.id)

        results.push({ name: p.name, status: 'updated' })
        continue
      }

      // Crear nuevo usuario
      const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { name: p.name },
      })

      if (authError || !authData?.user) {
        results.push({ name: p.name, status: 'error', error: authError?.message })
        continue
      }

      await adminClient.from('profiles').update({
        name: p.name,
        role: 'jugador',
        dorsal: p.number ?? null,
        position,
      }).eq('id', authData.user.id)

      results.push({ name: p.name, status: 'created', dorsal: p.number, position })
    }

    const created = results.filter(r => r.status === 'created').length
    const updated = results.filter(r => r.status === 'updated').length
    const errors = results.filter(r => r.status === 'error').length

    return NextResponse.json({
      success: true,
      created,
      updated,
      errors,
      results,
      message: `${created} jugadores creados, ${updated} actualizados${errors > 0 ? `, ${errors} errores` : ''}`,
    })
  } catch (err) {
    console.error('Sync players error:', err)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}
