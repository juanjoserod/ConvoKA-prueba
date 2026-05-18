import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import MiPerfilForm from '@/components/MiPerfilForm'

export default async function MiPerfilPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, name, nickname, position, dorsal, photo_url, birth_date, height_cm, weight_kg, mutualista, phone, emergency_contact, emergency_phone, jersey_size, dominant_foot, notes')
    .eq('id', user.id)
    .single()

  if (!profile) redirect('/dashboard')

  return <MiPerfilForm profile={profile} />
}
