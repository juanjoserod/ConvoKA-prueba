'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter, useSearchParams } from 'next/navigation'
import Image from 'next/image'

export default function LoginPage() {
  const searchParams = useSearchParams()
  const initialRecoveryMode =
    searchParams.get('type') === 'recovery' ||
    (typeof window !== 'undefined' && window.location.hash.includes('type=recovery'))
  const onboardingInfo = searchParams.get('onboarding') === 'ok'
    ? 'Contraseña creada correctamente. Ahora ingresá con tu email y esa contraseña.'
    : ''
  const authError = searchParams.get('error') === 'auth'
    ? 'El link de acceso venció o no es válido. Pedí uno nuevo.'
    : ''
  const [email, setEmail] = useState(() => searchParams.get('email') ?? '')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState(onboardingInfo || authError)
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [magicLoading, setMagicLoading] = useState(false)
  const [recoveryMode, setRecoveryMode] = useState(initialRecoveryMode)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryMode(true)
        if (session?.user?.email) {
          setEmail(session.user.email)
        }
      }
    })

    return () => listener.subscription.unsubscribe()
  }, [searchParams, supabase.auth])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    setInfo('')
    const normalizedEmail = email.trim().toLowerCase()
    const { error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password })
    if (error) {
      setError('Email o contraseña incorrectos')
      setLoading(false)
    } else {
      router.push('/dashboard')
      router.refresh()
    }
  }

  async function handleRecoveryPassword(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    setInfo('')

    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres')
      setLoading(false)
      return
    }

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden')
      setLoading(false)
      return
    }

    const response = await fetch('/api/onboarding/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    })
    const result = await response.json().catch(() => null)

    if (!response.ok || result?.error) {
      setError(result?.error || 'No se pudo guardar la contraseña')
      setLoading(false)
      return
    }

    await supabase.auth.signOut()
    const next = new URLSearchParams({
      onboarding: 'ok',
      ...(email ? { email } : {}),
    })
    router.push(`/login?${next.toString()}`)
    router.refresh()
  }

  async function handleGoogle() {
    setGoogleLoading(true)
    setError('')
    setInfo('')
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    })
    if (error) {
      setError('Error al iniciar con Google')
      setGoogleLoading(false)
    }
  }

  async function handleMagicLink() {
    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail) {
      setError('Ingresá el email del jugador')
      return
    }

    setMagicLoading(true)
    setError('')
    setInfo('')

    const { error } = await supabase.auth.signInWithOtp({
      email: normalizedEmail,
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/mi-perfil`,
      },
    })

    if (error) {
      setError('No se pudo enviar el link de acceso. Verificá el email o generá uno nuevo desde admin.')
      setMagicLoading(false)
      return
    }

    setInfo('Te mandamos un link de acceso al mail. Abrilo desde ese correo para entrar.')
    setMagicLoading(false)
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950">
      <div
        className="absolute inset-0 opacity-5"
        style={{
          backgroundImage: `repeating-linear-gradient(45deg, #16a34a 0px, #16a34a 1px, transparent 1px, transparent 20px)`,
        }}
      />

      <div className="relative w-full max-w-sm mx-4">
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-8 shadow-2xl">
          {/* Logo */}
          <div className="flex flex-col items-center mb-8">
            <div className="w-24 h-24 relative mb-4">
              <Image
                src="/club-logo.png"
                alt="Mi Club"
                fill
                className="object-contain mix-blend-multiply"
                priority
              />
            </div>
            <h1 className="text-xl font-bold text-white">Mi Club</h1>
            <p className="text-gray-400 text-sm mt-1">Acceso al portal del club</p>
          </div>

          {!recoveryMode && (
            <>
              <button
                onClick={handleGoogle}
                disabled={googleLoading}
                className="w-full flex items-center justify-center gap-3 bg-white hover:bg-gray-100 disabled:opacity-60 text-gray-800 font-semibold py-2.5 px-4 rounded-lg transition-colors mb-4"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                {googleLoading ? 'Redirigiendo...' : 'Continuar con Google'}
              </button>

              <div className="flex items-center gap-3 mb-4">
                <div className="flex-1 h-px bg-gray-800" />
                <span className="text-xs text-gray-600">jugadores: acceso por mail</span>
                <div className="flex-1 h-px bg-gray-800" />
              </div>
            </>
          )}

          <form onSubmit={recoveryMode ? handleRecoveryPassword : handleLogin} className="space-y-4">
            {info && (
              <div className="bg-green-900/30 border border-green-700 rounded-lg px-4 py-2.5 text-green-300 text-sm">
                {info}
              </div>
            )}
            {recoveryMode && (
              <div className="bg-green-900/20 border border-green-800 rounded-lg px-4 py-3 text-green-300 text-sm">
                Definí tu contraseña para activar el acceso de este jugador.
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1.5">Email</label>
              <input
                type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
                readOnly={recoveryMode}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:border-green-500 transition-colors read-only:opacity-70"
                placeholder="tu@email.com"
              />
            </div>
            {!recoveryMode && (
              <button
                type="button"
                onClick={handleMagicLink}
                disabled={magicLoading}
                className="w-full border border-green-700 bg-green-950/40 hover:bg-green-950/60 disabled:opacity-50 text-green-300 font-semibold py-2.5 px-4 rounded-lg transition-colors"
              >
                {magicLoading ? 'Enviando link...' : 'Enviar link de acceso al mail'}
              </button>
            )}
            {!recoveryMode && (
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-gray-800" />
                <span className="text-xs text-gray-600">o ingresá con contraseña</span>
                <div className="flex-1 h-px bg-gray-800" />
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1.5">
                {recoveryMode ? 'Nueva contraseña' : 'Contraseña'}
              </label>
              <input
                type="password" value={password} onChange={(e) => setPassword(e.target.value)} required={recoveryMode}
                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:border-green-500 transition-colors"
                placeholder="••••••••"
              />
            </div>
            {recoveryMode && (
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">Confirmar contraseña</label>
                <input
                  type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 focus:outline-none focus:border-green-500 transition-colors"
                  placeholder="••••••••"
                />
              </div>
            )}
            {error && (
              <div className="bg-red-900/30 border border-red-700 rounded-lg px-4 py-2.5 text-red-400 text-sm">{error}</div>
            )}
            <button type="submit" disabled={loading}
              className="w-full bg-green-600 hover:bg-green-500 disabled:bg-green-800 disabled:cursor-not-allowed text-white font-semibold py-2.5 px-4 rounded-lg transition-colors mt-2">
              {loading ? (recoveryMode ? 'Guardando...' : 'Ingresando...') : (recoveryMode ? 'Guardar contraseña' : 'Ingresar')}
            </button>
          </form>
        </div>
        <p className="text-center text-gray-600 text-xs mt-6">Temporada 2026 · Liga PRO Uruguay</p>
      </div>
    </div>
  )
}
