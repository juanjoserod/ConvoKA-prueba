import type { NextConfig } from 'next'
import path from 'path'

// Supabase project hostname used in CSP (read from env at build time or fallback)
const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : '*.supabase.co'

const nextConfig: NextConfig = {
  // Fix: multiple lockfiles warning — pin workspace root to this project
  turbopack: {
    root: path.resolve(__dirname),
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          // ── Prevent MIME sniffing (A05) ──────────────────────────────────
          { key: 'X-Content-Type-Options', value: 'nosniff' },

          // ── Clickjacking protection (A05) ─────────────────────────────────
          { key: 'X-Frame-Options', value: 'DENY' },

          // ── Legacy XSS filter (A05) ───────────────────────────────────────
          { key: 'X-XSS-Protection', value: '1; mode=block' },

          // ── Referrer leakage (A02) ────────────────────────────────────────
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },

          // ── Disable unused browser features (A05) ─────────────────────────
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },

          // ── DNS prefetch (privacy) ────────────────────────────────────────
          { key: 'X-DNS-Prefetch-Control', value: 'off' },

          // ── HSTS – enforce HTTPS for 1 year (A02) ────────────────────────
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },

          // ── Content Security Policy (A03, A05) ───────────────────────────
          // Next.js App Router + Tailwind CSS-in-JS require unsafe-inline for
          // styles and scripts. CSP still significantly restricts:
          //   • connect-src → only our origin + Supabase
          //   • img-src     → only trusted image hosts
          //   • frame-ancestors → prevents embedding
          //   • form-action  → prevents form hijacking
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              // Next.js requires unsafe-inline + unsafe-eval for App Router hydration
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              // Tailwind CSS-in-JS + inline styles
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              // Supabase Storage images + data URIs + LigaPro team shields
              `img-src 'self' data: blob: https://${supabaseHost} https://sistema.ligapro.uy`,
              // API calls: only own origin + Supabase REST/Realtime
              `connect-src 'self' https://${supabaseHost} wss://${supabaseHost}`,
              // Fonts
              "font-src 'self' https://fonts.gstatic.com",
              // Prevent <frame>/<iframe> embedding of this app
              "frame-ancestors 'none'",
              // Forms can only submit to same origin
              "form-action 'self'",
              // Restrict <base> tag
              "base-uri 'self'",
            ].join('; '),
          },
        ],
      },
    ]
  },
}

export default nextConfig
