'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import {
  LayoutDashboard,
  Users,
  Trophy,
  DollarSign,
  ImageIcon,
  LogOut,
  Menu,
  X,
  Upload,
  Newspaper,
  MessageCircle,
  Send,
  Camera,
  UserCircle2,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

const nav = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/mi-perfil', label: 'Mi perfil', icon: UserCircle2 },
  { href: '/jugadores', label: 'Jugadores', icon: Users },
  { href: '/partidos', label: 'Partidos', icon: Trophy },
  { href: '/pagos', label: 'Pagos', icon: DollarSign },
  { href: '/galeria', label: 'Galería', icon: ImageIcon },
]

const adminNav = [
  { href: '/admin/noticias', label: 'Noticias', icon: Newspaper },
  { href: '/admin/galeria', label: 'Galería', icon: Camera },
  { href: '/admin/importar', label: 'Importar datos', icon: Upload },
  { href: '/admin/telegram', label: 'Telegram Bot', icon: Send },
  { href: '/admin/whatsapp', label: 'WhatsApp Bot', icon: MessageCircle },
]

const HL = "Space Grotesk, sans-serif"

type SidebarContentProps = {
  pathname: string
  role: string | null
  mobileOpenSetter: (open: boolean) => void
  handleLogout: () => Promise<void>
}

function SidebarContent({ pathname, role, mobileOpenSetter, handleLogout }: SidebarContentProps) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-5 py-5 border-b border-[#bdcabc]/40">
        <div className="w-10 h-10 relative shrink-0">
          <Image src="/club-logo.png" alt="Mi Club" fill sizes="40px" className="object-contain mix-blend-multiply" />
        </div>
        <div>
          <p className="text-sm font-black text-[#1a1c1c] leading-tight" style={{ fontFamily: HL }}>
            Mi Club
          </p>
          <p className="text-[10px] text-[#5f5e5e] uppercase tracking-[0.15em] font-bold" style={{ fontFamily: HL }}>
            Club S. y Deportivo
          </p>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-0.5">
        {nav.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== '/dashboard' && pathname.startsWith(href))
          return (
            <Link
              key={href}
              href={href}
              onClick={() => mobileOpenSetter(false)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold tracking-tight transition-all duration-150 ${
                active
                  ? 'bg-[#006a37] text-white shadow-sm'
                  : 'text-[#5f5e5e] hover:bg-[#eeeeee] hover:text-[#1a1c1c]'
              }`}
              style={{ fontFamily: HL }}
            >
              <Icon size={17} strokeWidth={active ? 2.5 : 2} />
              {label}
            </Link>
          )
        })}
      </nav>

      {role === 'admin' && (
        <div className="px-3 py-2 border-t border-[#bdcabc]/40">
          <p className="text-[10px] text-[#5f5e5e] uppercase tracking-[0.15em] font-bold px-3 py-2" style={{ fontFamily: HL }}>
            Admin
          </p>
          {adminNav.map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href)
            return (
              <Link
                key={href}
                href={href}
                onClick={() => mobileOpenSetter(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold tracking-tight transition-all duration-150 ${
                  active
                    ? 'bg-[#006a37] text-white shadow-sm'
                    : 'text-[#5f5e5e] hover:bg-[#eeeeee] hover:text-[#1a1c1c]'
                }`}
                style={{ fontFamily: HL }}
              >
                <Icon size={17} strokeWidth={active ? 2.5 : 2} />
                {label}
              </Link>
            )
          })}
        </div>
      )}

      <div className="px-3 py-4 border-t border-[#bdcabc]/40">
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold tracking-tight text-[#5f5e5e] hover:bg-[#ffdad6] hover:text-[#ba1a1a] transition-all w-full"
          style={{ fontFamily: HL }}
        >
          <LogOut size={17} strokeWidth={2} />
          Cerrar sesión
        </button>
      </div>
    </div>
  )
}

export default function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  // useMemo so createBrowserClient singleton is stable across renders
  const supabase = useMemo(() => createClient(), [])
  const [mobileOpen, setMobileOpen] = useState(false)
  const [role, setRole] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true

    async function loadRole() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
          router.push('/login')
          return
        }
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .single()
        if (mounted) setRole(profile?.role ?? null)
      } catch {
        // Network error or token refresh failure — send to login
        if (mounted) router.push('/login')
      }
    }

    loadRole()

    // Listen for token refresh failures and sign-out events
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' || event === 'TOKEN_REFRESHED') {
        if (event === 'SIGNED_OUT') router.push('/login')
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [supabase, router])

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col w-60 bg-white border-r border-[#bdcabc]/40 shrink-0">
        <SidebarContent pathname={pathname} role={role} mobileOpenSetter={setMobileOpen} handleLogout={handleLogout} />
      </aside>

      {/* Mobile top bar */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 flex items-center justify-between px-4 py-3 bg-white/90 backdrop-blur-md border-b border-[#bdcabc]/40 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 relative">
            <Image src="/club-logo.png" alt="Mi Club" fill sizes="32px" className="object-contain mix-blend-multiply" />
          </div>
          <span className="font-black text-[#1a1c1c] text-sm" style={{ fontFamily: HL }}>
            Mi Club
          </span>
        </div>
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="text-[#5f5e5e] hover:text-[#1a1c1c] p-1 transition-colors"
        >
          {mobileOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {/* Mobile spacer */}
      <div className="lg:hidden h-[53px] shrink-0" />

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="w-64 bg-white border-r border-[#bdcabc]/40 shadow-xl">
            <SidebarContent pathname={pathname} role={role} mobileOpenSetter={setMobileOpen} handleLogout={handleLogout} />
          </div>
          <div className="flex-1 bg-[#1a1c1c]/20 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
        </div>
      )}
    </>
  )
}
