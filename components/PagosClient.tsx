'use client'

import { Fragment, useState, useCallback } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import type { PagosPageData, PlayerWithPayments, PaymentRow } from '@/app/(app)/pagos/page'
import { CUOTA_FIJA, PRECIO_POR_PARTIDO, APERTURA_PRECIO_POR_PARTIDO } from '@/lib/copa-payments'

const HL = 'Space Grotesk, sans-serif'

// ─── Export helpers ───────────────────────────────────────────────────────────

function paymentStatus(payment: PaymentRow | null): string {
  if (!payment) return 'Sin registro'
  return payment.paid ? 'Pago' : 'Pendiente'
}

function exportToCSV(players: PlayerWithPayments[]) {
  const headers = ['Jugador', 'Apodo', 'Fichaje', 'Copa de Verano', 'Estado Copa', 'Apertura 1/2', 'Estado Apertura 1/2', 'Apertura 2/2', 'Estado Apertura 2/2']
  const rows = players.map(p => [
    p.name,
    p.nickname ?? '',
    p.fichaje_pago ? 'Pago' : 'Pendiente',
    `$${p.cuotaCopa}`,
    paymentStatus(p.copaPayment),
    `$${p.aperturaCuota1}`,
    paymentStatus(p.aperturaPayment1),
    `$${p.aperturaCuota2}`,
    paymentStatus(p.aperturaPayment2),
  ])
  const csv = [headers, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = 'pagos-club.csv'; a.click()
  URL.revokeObjectURL(url)
}

async function exportToXLSX(players: PlayerWithPayments[]) {
  // Dynamic import so xlsx doesn't block initial page compilation
  const XLSX = await import('xlsx')
  const headers = ['Jugador', 'Apodo', 'Fichaje', 'Copa de Verano ($)', 'Estado Copa', 'Apertura 1/2 ($)', 'Estado Apertura 1/2', 'Apertura 2/2 ($)', 'Estado Apertura 2/2']
  const rows = players.map(p => [
    p.name,
    p.nickname ?? '',
    p.fichaje_pago ? 'Pago' : 'Pendiente',
    p.cuotaCopa,
    paymentStatus(p.copaPayment),
    p.aperturaCuota1,
    paymentStatus(p.aperturaPayment1),
    p.aperturaCuota2,
    paymentStatus(p.aperturaPayment2),
  ])
  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows])
  ws['!cols'] = [{ wch: 24 }, { wch: 14 }, { wch: 12 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 18 }, { wch: 16 }, { wch: 18 }]
  XLSX.utils.book_append_sheet(wb, ws, 'Pagos')
  XLSX.writeFile(wb, 'pagos-club.xlsx')
}

function exportToPDF(players: PlayerWithPayments[]) {
  const tbody = players.map(p => `
    <tr>
      <td>${p.name}${p.nickname ? ` <em>"${p.nickname}"</em>` : ''}</td>
      <td class="${p.fichaje_pago ? 'ok' : 'pend'}">${p.fichaje_pago ? '✓ Pago' : '✗ Pend.'}</td>
      <td>$${p.cuotaCopa.toLocaleString()}</td>
      <td class="${p.copaPayment?.paid ? 'ok' : 'pend'}">${paymentStatus(p.copaPayment)}</td>
      <td>$${p.aperturaCuota1.toLocaleString()}</td>
      <td class="${p.aperturaPayment1?.paid ? 'ok' : 'pend'}">${paymentStatus(p.aperturaPayment1)}</td>
      <td>$${p.aperturaCuota2.toLocaleString()}</td>
      <td class="${p.aperturaPayment2?.paid ? 'ok' : 'pend'}">${paymentStatus(p.aperturaPayment2)}</td>
    </tr>`).join('')

  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
  <title>Pagos — Mi Club FC</title>
  <style>
    body { font-family: Arial, sans-serif; font-size: 11px; margin: 20px; color: #1a1c1c; }
    h1 { font-size: 16px; margin-bottom: 4px; }
    p.sub { color: #666; margin: 0 0 16px; font-size: 10px; }
    table { border-collapse: collapse; width: 100%; }
    th { background: #1a1c1c; color: #fff; padding: 6px 8px; text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .05em; }
    td { padding: 5px 8px; border-bottom: 1px solid #eee; }
    tr:nth-child(even) td { background: #f9f9f9; }
    .ok { color: #006a37; font-weight: bold; }
    .pend { color: #93000a; font-weight: bold; }
    @media print { @page { margin: 1.5cm; } }
  </style></head><body>
  <h1>Gestión de Cuotas — Mi Club FC</h1>
  <p class="sub">Generado el ${new Date().toLocaleDateString('es-UY', { day:'2-digit', month:'long', year:'numeric' })}</p>
  <table>
    <thead><tr>
      <th>Jugador</th><th>Fichaje</th><th>Copa</th><th>Est. Copa</th>
      <th>Apertura 1/2</th><th>Est. A1</th><th>Apertura 2/2</th><th>Est. A2</th>
    </tr></thead>
    <tbody>${tbody}</tbody>
  </table>
  <script>window.onload=()=>{ window.print() }<\/script>
  </body></html>`

  const w = window.open('', '_blank', 'width=900,height=600')
  if (w) { w.document.write(html); w.document.close() }
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function Avatar({ player }: { player: Pick<PlayerWithPayments, 'name' | 'nickname' | 'photo_url'> }) {
  const initials = player.name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="w-9 h-9 rounded-full bg-[#eeeeee] flex items-center justify-center shrink-0 overflow-hidden">
      {player.photo_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={player.photo_url} alt={player.name} className="w-full h-full object-cover" />
      ) : (
        <span className="text-xs font-black text-[#5f5e5e]" style={{ fontFamily: HL }}>
          {initials}
        </span>
      )}
    </div>
  )
}

// ─── Cuota badge (clickable) ─────────────────────────────────────────────────

type CuotaBadgeProps = {
  player: PlayerWithPayments
  onToggle?: (player: PlayerWithPayments) => Promise<void>
  toggling: boolean
}

function CuotaBadge({ player, onToggle, toggling }: CuotaBadgeProps) {
  const { cuotaCopa, copaMatchesPlayed, copaPayment, exento } = player
  const canToggle = Boolean(onToggle) && !exento

  let badgeClasses: string
  if (exento) {
    badgeClasses =
      'bg-[#e5e2e1] text-[#474646] text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-flex items-center gap-1 cursor-default'
  } else if (!copaPayment) {
    badgeClasses =
      `bg-[#f3f3f3] text-[#5f5e5e] text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-flex items-center gap-1 transition-colors select-none ${canToggle ? 'cursor-pointer hover:bg-[#e5e5e5]' : 'cursor-default'}`
  } else if (copaPayment.paid) {
    badgeClasses =
      `bg-[#87faaa] text-[#00210d] text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-flex items-center gap-1 transition-colors select-none ${canToggle ? 'cursor-pointer hover:bg-[#6ef09a]' : 'cursor-default'}`
  } else {
    badgeClasses =
      `bg-[#ffdad6] text-[#93000a] text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-flex items-center gap-1 transition-colors select-none ${canToggle ? 'cursor-pointer hover:bg-[#ffc9c4]' : 'cursor-default'}`
  }

  const tooltipText = exento
    ? `Exento de cuota fija · ${copaMatchesPlayed} PJ × $${PRECIO_POR_PARTIDO} = $${cuotaCopa.toLocaleString()}`
    : `$${CUOTA_FIJA} fija + ${copaMatchesPlayed} PJ × $${PRECIO_POR_PARTIDO} = $${cuotaCopa.toLocaleString()}`

  function handleClick() {
    if (!onToggle || exento || toggling) return
    onToggle(player)
  }

  return (
    <div className="relative group inline-block">
      <span
        className={badgeClasses}
        style={{ fontFamily: HL }}
        onClick={handleClick}
        title={canToggle ? (copaPayment?.paid ? 'Marcar como pendiente' : 'Marcar como pagado') : undefined}
      >
        {toggling ? (
          <svg
            className="animate-spin"
            xmlns="http://www.w3.org/2000/svg"
            width="10"
            height="10"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 12a9 9 0 1 1-6.219-8.56" />
          </svg>
        ) : !copaPayment ? (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="10"
            height="10"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="12" x2="12" y1="5" y2="19" />
            <line x1="5" x2="19" y1="12" y2="12" />
          </svg>
        ) : copaPayment.paid ? (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="10"
            height="10"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        ) : null}
        {exento ? 'Exento · ' : ''}${cuotaCopa.toLocaleString()}
      </span>
      <div
        className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block z-10 bg-[#1a1c1c] text-white text-xs rounded-lg px-3 py-2 whitespace-nowrap shadow-lg pointer-events-none"
        style={{ fontFamily: HL }}
      >
        {tooltipText}
        <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#1a1c1c]" />
      </div>
    </div>
  )
}

function formatMonthLabel(month: string) {
  return format(new Date(`${month.slice(0, 7)}-01`), 'MMMM yyyy', { locale: es })
}

function PaymentStatusPill({ paid }: { paid: boolean }) {
  return paid ? (
    <span
      className="bg-[#87faaa] text-[#00210d] text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-block"
      style={{ fontFamily: HL }}
    >
      Pago
    </span>
  ) : (
    <span
      className="bg-[#ffdad6] text-[#93000a] text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-block"
      style={{ fontFamily: HL }}
    >
      Pendiente
    </span>
  )
}

function FichajeBadge({
  paid,
  onToggle,
  toggling = false,
}: {
  paid: boolean
  onToggle?: () => void
  toggling?: boolean
}) {
  const classes = paid
    ? `bg-[#87faaa] text-[#00210d] text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-flex items-center gap-1 ${onToggle ? 'cursor-pointer hover:bg-[#6ef09a]' : ''}`
    : `bg-[#ffdad6] text-[#93000a] text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-flex items-center gap-1 ${onToggle ? 'cursor-pointer hover:bg-[#ffc9c4]' : ''}`

  return paid ? (
    <span
      className={classes}
      style={{ fontFamily: HL }}
      onClick={toggling ? undefined : onToggle}
    >
      <span>{toggling ? '…' : '✓'}</span> Pago
    </span>
  ) : (
    <span
      className={classes}
      style={{ fontFamily: HL }}
      onClick={toggling ? undefined : onToggle}
    >
      <span>{toggling ? '…' : '✗'}</span> Pendiente
    </span>
  )
}

// ─── Apertura cuota badge ────────────────────────────────────────────────────

type AperturaBadgeProps = {
  cuota: number
  matchesPlayed: number
  exento: boolean
  payment: PaymentRow | null
  onToggle?: (paid: boolean) => void
  toggling?: boolean
}

function AperturaBadge({ cuota, matchesPlayed, exento, payment, onToggle, toggling }: AperturaBadgeProps) {
  const canToggle = Boolean(onToggle)
  const paid = payment?.paid ?? false

  let badgeClasses: string
  if (exento && matchesPlayed === 0) {
    badgeClasses = 'bg-[#e5e2e1] text-[#474646] text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-flex items-center gap-1 cursor-default'
  } else if (!payment) {
    badgeClasses = `bg-[#f3f3f3] text-[#5f5e5e] text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-flex items-center gap-1 ${canToggle ? 'cursor-pointer hover:bg-[#e5e5e5]' : 'cursor-default'}`
  } else if (paid) {
    badgeClasses = `bg-[#87faaa] text-[#00210d] text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-flex items-center gap-1 ${canToggle ? 'cursor-pointer hover:bg-[#6ef09a]' : 'cursor-default'}`
  } else {
    badgeClasses = `bg-[#ffdad6] text-[#93000a] text-[9px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider inline-flex items-center gap-1 ${canToggle ? 'cursor-pointer hover:bg-[#ffc9c4]' : 'cursor-default'}`
  }

  const tooltipText = exento
    ? `Exento fija · ${matchesPlayed} PJ × $${APERTURA_PRECIO_POR_PARTIDO} = $${cuota.toLocaleString()}`
    : `$${APERTURA_PRECIO_POR_PARTIDO} fija/partido · ${matchesPlayed} PJ · Total $${cuota.toLocaleString()}`

  return (
    <div className="relative group inline-block">
      <span
        className={badgeClasses}
        style={{ fontFamily: HL }}
        onClick={canToggle && !toggling ? () => onToggle?.(!paid) : undefined}
        title={canToggle ? (paid ? 'Marcar pendiente' : 'Marcar pagado') : undefined}
      >
        {toggling ? '…' : paid ? '✓' : exento && matchesPlayed === 0 ? 'Exento' : null}
        ${cuota.toLocaleString()}
      </span>
      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block z-10 bg-[#1a1c1c] text-white text-xs rounded-lg px-3 py-2 whitespace-nowrap shadow-lg pointer-events-none" style={{ fontFamily: HL }}>
        {tooltipText}
        <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#1a1c1c]" />
      </div>
      {matchesPlayed > 0 && (
        <div className="text-[9px] text-[#9e9e9e] mt-0.5 text-center" style={{ fontFamily: HL }}>
          {matchesPlayed} PJ
        </div>
      )}
    </div>
  )
}

type PaymentBreakdownCardProps = {
  player: PlayerWithPayments
  isAdmin: boolean
  cuotaToggling: boolean
  fichajeToggling: boolean
  onSetCuotaPaid: (player: PlayerWithPayments, paid: boolean) => Promise<void>
  onSetFichajePaid: (player: PlayerWithPayments, paid: boolean) => Promise<void>
}

function PaymentBreakdownCard({
  player,
  isAdmin,
  cuotaToggling,
  fichajeToggling,
  onSetCuotaPaid,
  onSetFichajePaid,
}: PaymentBreakdownCardProps) {
  const fixedPortion = player.exento ? 0 : CUOTA_FIJA
  const variablePortion = player.copaMatchesPlayed * PRECIO_POR_PARTIDO
  const cuotaState = player.copaPayment?.paid ? 'Pagada' : player.copaPayment ? 'Pendiente' : 'Sin registro'
  const extraPayments = [...player.paymentHistory]
    .filter((payment) =>
      payment.id !== player.copaPayment?.id &&
      payment.payment_type !== 'cuota_mensual' &&
      payment.payment_type !== 'cuota_copa' &&
      payment.payment_type !== 'fichaje' &&
      payment.payment_type !== 'otro',
    )
    .sort((a, b) => b.month.localeCompare(a.month))

  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="rounded-2xl bg-[#f8faf8] border border-[#e4efe8] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#006a37]" style={{ fontFamily: HL }}>
              Desglose de cuota
            </p>
            <p className="text-lg font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
              ${player.cuotaCopa.toLocaleString()}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#5f5e5e] font-black" style={{ fontFamily: HL }}>
              Estado
            </p>
            <p className="text-sm font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
              {cuotaState}
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-white px-4 py-3 border border-[#eeeeee]">
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#5f5e5e] font-black" style={{ fontFamily: HL }}>
              Fija
            </p>
            <p className="text-lg font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
              ${fixedPortion.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl bg-white px-4 py-3 border border-[#eeeeee]">
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#5f5e5e] font-black" style={{ fontFamily: HL }}>
              Variable
            </p>
            <p className="text-lg font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
              ${variablePortion.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl bg-white px-4 py-3 border border-[#eeeeee]">
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#5f5e5e] font-black" style={{ fontFamily: HL }}>
              Partidos
            </p>
            <p className="text-lg font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
              {player.copaMatchesPlayed} PJ
            </p>
          </div>
        </div>

        <p className="text-xs text-[#5f5e5e] mt-4" style={{ fontFamily: HL }}>
          {player.exento
            ? `Exento de cuota fija. Cálculo actual: ${player.copaMatchesPlayed} × $${PRECIO_POR_PARTIDO}.`
            : `Cálculo actual: $${CUOTA_FIJA} + (${player.copaMatchesPlayed} × $${PRECIO_POR_PARTIDO}).`}
        </p>

        {isAdmin && (
          <div className="flex flex-wrap gap-2 mt-4">
            <button
              type="button"
              onClick={() => onSetCuotaPaid(player, true)}
              disabled={cuotaToggling}
              className="px-4 py-2 rounded-xl bg-[#006a37] hover:bg-[#008647] disabled:bg-[#d8e8dc] text-white text-[11px] font-black uppercase tracking-wider transition-colors"
              style={{ fontFamily: HL }}
            >
              {cuotaToggling ? 'Guardando…' : 'Marcar como pagado'}
            </button>
            <button
              type="button"
              onClick={() => onSetCuotaPaid(player, false)}
              disabled={cuotaToggling}
              className="px-4 py-2 rounded-xl bg-[#fff1ef] hover:bg-[#ffe4df] disabled:bg-[#f8e5e1] text-[#93000a] text-[11px] font-black uppercase tracking-wider transition-colors"
              style={{ fontFamily: HL }}
            >
              Marcar como pendiente
            </button>
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-white border border-[#eeeeee] p-4">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#5f5e5e]" style={{ fontFamily: HL }}>
              Conceptos
            </p>
            <p className="text-sm font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
              Estado controlado
            </p>
          </div>
          <Link
            href={`/jugadores/${player.id}`}
            className="text-[11px] font-black uppercase tracking-wider text-[#006a37] hover:text-[#008647] transition-colors"
            style={{ fontFamily: HL }}
          >
            Ver ficha
          </Link>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#fafafa] px-3 py-2.5 border border-[#f0f0f0]">
            <div>
              <p className="text-sm font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
                Fichaje
              </p>
              <p className="text-[11px] text-[#5f5e5e]">Control directo del admin</p>
            </div>
            <div className="flex flex-col items-end gap-2">
              <FichajeBadge paid={player.fichaje_pago} />
              {isAdmin && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onSetFichajePaid(player, true)}
                    disabled={fichajeToggling}
                    className="text-[10px] font-black uppercase tracking-wider text-[#006a37] disabled:text-[#9fb8a8]"
                    style={{ fontFamily: HL }}
                  >
                    Marcar pago
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetFichajePaid(player, false)}
                    disabled={fichajeToggling}
                    className="text-[10px] font-black uppercase tracking-wider text-[#93000a] disabled:text-[#d0a3a0]"
                    style={{ fontFamily: HL }}
                  >
                    Marcar pendiente
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#fafafa] px-3 py-2.5 border border-[#f0f0f0]">
            <div>
              <p className="text-sm font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
                Cuota Copa de Verano
              </p>
              <p className="text-[11px] text-[#5f5e5e]">
                {player.copaPayment ? formatMonthLabel(player.copaPayment.month) : 'Sin registro aún'}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
                ${player.cuotaCopa.toLocaleString()}
              </p>
              <PaymentStatusPill paid={Boolean(player.copaPayment?.paid)} />
            </div>
          </div>

          {extraPayments.map((payment: PaymentRow) => (
            <div key={payment.id} className="flex items-center justify-between gap-3 rounded-xl bg-[#fafafa] px-3 py-2.5 border border-[#f0f0f0]">
              <div>
                <p className="text-sm font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
                  {payment.notes || payment.rival || payment.payment_type.replaceAll('_', ' ')}
                </p>
                <p className="text-[11px] text-[#5f5e5e]">
                  {formatMonthLabel(payment.month)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
                  ${payment.amount.toLocaleString()}
                </p>
                <PaymentStatusPill paid={payment.paid} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ─── "Añadir pagos" modal (two tabs) ─────────────────────────────────────────

type AnadirPagosModalProps = {
  players: PlayerWithPayments[]
  onClose: () => void
  onSuccess: () => void
}

function AnadirPagosModal({ players, onClose, onSuccess }: AnadirPagosModalProps) {
  const currentMonth = new Date().toISOString().slice(0, 7)

  // Tab state
  const [tab, setTab] = useState<'individual' | 'custom'>('individual')

  // Shared fields
  const [amount, setAmount] = useState(400)
  const [month, setMonth] = useState(currentMonth)
  const [notes, setNotes] = useState('')
  const [paymentType, setPaymentType] = useState<'cuota_copa' | 'cuota_apertura_1' | 'cuota_apertura_2' | 'fichaje' | 'cuota_mensual' | 'otro'>('cuota_copa')

  // Individual tab
  const [selectedPlayerId, setSelectedPlayerId] = useState('')

  // Custom tab
  const [checkedPlayers, setCheckedPlayers] = useState<Set<string>>(
    new Set(players.map((p) => p.id)),
  )

  // Loading / progress / error
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)

  // ── Custom tab helpers ──────────────────────────────────────────────────────

  function toggleAll() {
    if (checkedPlayers.size === players.length) {
      setCheckedPlayers(new Set())
    } else {
      setCheckedPlayers(new Set(players.map((p) => p.id)))
    }
  }

  function togglePlayer(id: string) {
    setCheckedPlayers((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // ── Submit handlers ─────────────────────────────────────────────────────────

  async function postPayment(playerId: string) {
    const res = await fetch('/api/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        player_id: playerId,
        month,
        amount,
        paid: false,
        notes: notes.trim() || null,
        payment_type: paymentType,
      }),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
  }

  async function handleIndividualSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedPlayerId) return
    setError(null)
    setLoading(true)
    setProgress({ done: 0, total: 1 })
    try {
      await postPayment(selectedPlayerId)
      setProgress({ done: 1, total: 1 })
      onSuccess()
      onClose()
    } catch {
      setError('No se pudo registrar el pago. Intentá de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  async function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault()
    const targets = players.filter((p) => checkedPlayers.has(p.id))
    if (targets.length === 0) return
    setError(null)
    setLoading(true)
    setProgress({ done: 0, total: targets.length })

    let failed = 0
    for (let i = 0; i < targets.length; i++) {
      try {
        await postPayment(targets[i].id)
      } catch {
        failed++
      }
      setProgress({ done: i + 1, total: targets.length })
    }

    setLoading(false)
    if (failed > 0) {
      setError(`${failed} pago(s) no se pudieron registrar.`)
    } else {
      onSuccess()
      onClose()
    }
  }

  const allChecked = checkedPlayers.size === players.length
  const noneChecked = checkedPlayers.size === 0

  // ── Shared form fields ──────────────────────────────────────────────────────

  const sharedFields = (
    <>
      {/* Amount */}
      <div>
        <label
          className="block text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5"
          style={{ fontFamily: HL }}
        >
          Concepto
        </label>
        <select
          value={paymentType}
          onChange={(e) => setPaymentType(e.target.value as 'cuota_copa' | 'cuota_apertura_1' | 'cuota_apertura_2' | 'fichaje' | 'cuota_mensual' | 'otro')}
          disabled={loading}
          className="w-full bg-[#f3f3f3] rounded-xl px-4 py-2.5 text-sm font-black text-[#1a1c1c] outline-none focus:ring-2 focus:ring-[#006a37] disabled:opacity-50"
          style={{ fontFamily: HL }}
        >
          <option value="cuota_copa">Cuota Copa de Verano</option>
          <option value="cuota_apertura_1">Apertura 1/2 (Jornadas 1–5)</option>
          <option value="cuota_apertura_2">Apertura 2/2 (Jornadas 6–10)</option>
          <option value="fichaje">Fichaje</option>
          <option value="cuota_mensual">Cuota mensual</option>
          <option value="otro">Otro</option>
        </select>
      </div>

      <div>
        <label
          className="block text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5"
          style={{ fontFamily: HL }}
        >
          Monto (UYU)
        </label>
        <input
          type="number"
          min={0}
          max={1000000}
          value={amount}
          onChange={(e) => setAmount(Number(e.target.value))}
          required
          disabled={loading}
          className="w-full bg-[#f3f3f3] rounded-xl px-4 py-2.5 text-sm font-black text-[#1a1c1c] outline-none focus:ring-2 focus:ring-[#006a37] disabled:opacity-50"
          style={{ fontFamily: HL }}
        />
      </div>

      {/* Month */}
      <div>
        <label
          className="block text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5"
          style={{ fontFamily: HL }}
        >
          Mes
        </label>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          required
          disabled={loading}
          className="w-full bg-[#f3f3f3] rounded-xl px-4 py-2.5 text-sm font-black text-[#1a1c1c] outline-none focus:ring-2 focus:ring-[#006a37] disabled:opacity-50"
          style={{ fontFamily: HL }}
        />
      </div>

      {/* Notes */}
      <div>
        <label
          className="block text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5"
          style={{ fontFamily: HL }}
        >
          Notas (opcional)
        </label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={loading}
          placeholder="Ej: Copa de Verano"
          rows={2}
          className="w-full bg-[#f3f3f3] rounded-xl px-4 py-2.5 text-sm text-[#1a1c1c] outline-none focus:ring-2 focus:ring-[#006a37] disabled:opacity-50 resize-none"
          style={{ fontFamily: HL }}
        />
      </div>
    </>
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={!loading ? onClose : undefined}
      />

      {/* Panel */}
      <div className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
              Añadir pagos
            </h2>
          <p className="text-xs text-[#5f5e5e] mt-0.5">
              Registrá pagos para uno o varios jugadores
          </p>
          </div>
          <button
            onClick={onClose}
            disabled={loading}
            className="w-8 h-8 rounded-full bg-[#f3f3f3] hover:bg-[#e2e2e2] flex items-center justify-center transition-colors disabled:opacity-40 shrink-0"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#1a1c1c"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" x2="6" y1="6" y2="18" />
              <line x1="6" x2="18" y1="6" y2="18" />
            </svg>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-[#f3f3f3] rounded-xl p-1">
          <button
            onClick={() => setTab('individual')}
            disabled={loading}
            className={`flex-1 text-[11px] font-black uppercase tracking-wider py-2 rounded-lg transition-colors ${
              tab === 'individual'
                ? 'bg-white text-[#1a1c1c] shadow-sm'
                : 'text-[#5f5e5e] hover:text-[#1a1c1c]'
            }`}
            style={{ fontFamily: HL }}
          >
            Por jugador
          </button>
          <button
            onClick={() => setTab('custom')}
            disabled={loading}
            className={`flex-1 text-[11px] font-black uppercase tracking-wider py-2 rounded-lg transition-colors ${
              tab === 'custom'
                ? 'bg-white text-[#1a1c1c] shadow-sm'
                : 'text-[#5f5e5e] hover:text-[#1a1c1c]'
            }`}
            style={{ fontFamily: HL }}
          >
            Personalizado
          </button>
        </div>

        {/* ── Tab: Por jugador ── */}
        {tab === 'individual' && (
          <form onSubmit={handleIndividualSubmit} className="space-y-4">
            {/* Player selector */}
            <div>
              <label
                className="block text-[10px] font-black uppercase tracking-widest text-[#5f5e5e] mb-1.5"
                style={{ fontFamily: HL }}
              >
                Jugador
              </label>
              <select
                value={selectedPlayerId}
                onChange={(e) => setSelectedPlayerId(e.target.value)}
                required
                disabled={loading}
                className="w-full bg-[#f3f3f3] rounded-xl px-4 py-2.5 text-sm font-black text-[#1a1c1c] outline-none focus:ring-2 focus:ring-[#006a37] disabled:opacity-50"
                style={{ fontFamily: HL }}
              >
                <option value="">Seleccioná un jugador…</option>
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}{p.nickname ? ` "${p.nickname}"` : ''}
                  </option>
                ))}
              </select>
            </div>

            {sharedFields}

            {/* Progress */}
            {progress && (
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-[#5f5e5e] font-bold" style={{ fontFamily: HL }}>
                  <span>Procesando…</span>
                  <span>{progress.done}/{progress.total}</span>
                </div>
                <div className="w-full bg-[#eeeeee] rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-[#006a37] h-full rounded-full transition-all duration-200"
                    style={{ width: `${(progress.done / progress.total) * 100}%` }}
                  />
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs text-[#93000a] bg-[#ffdad6] rounded-xl px-3 py-2" style={{ fontFamily: HL }}>
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || !selectedPlayerId}
              className="w-full bg-[#006a37] hover:bg-[#008647] text-white text-xs font-black uppercase tracking-wider py-3 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              style={{ fontFamily: HL }}
            >
              {loading ? (
                <>
                  <svg
                    className="animate-spin"
                    xmlns="http://www.w3.org/2000/svg"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                  </svg>
                  Procesando…
                </>
              ) : (
                <>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <line x1="12" x2="12" y1="5" y2="19" />
                    <line x1="5" x2="19" y1="12" y2="12" />
                  </svg>
                  Añadir pago
                </>
              )}
            </button>
          </form>
        )}

        {/* ── Tab: Personalizado ── */}
        {tab === 'custom' && (
          <form onSubmit={handleCustomSubmit} className="space-y-4">
            {/* Player checklist */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label
                  className="text-[10px] font-black uppercase tracking-widest text-[#5f5e5e]"
                  style={{ fontFamily: HL }}
                >
                  Jugadores ({checkedPlayers.size} seleccionados)
                </label>
                <button
                  type="button"
                  onClick={toggleAll}
                  disabled={loading}
                  className="text-[10px] font-black text-[#006a37] hover:text-[#008647] transition-colors disabled:opacity-50"
                  style={{ fontFamily: HL }}
                >
                  {allChecked ? 'Deseleccionar todos' : 'Seleccionar todos'}
                </button>
              </div>
              <div className="max-h-40 overflow-y-auto rounded-xl border border-[#eeeeee] divide-y divide-[#f3f3f3]">
                {players.map((p) => (
                  <label
                    key={p.id}
                    className="flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-[#f9f9f9] transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={checkedPlayers.has(p.id)}
                      onChange={() => togglePlayer(p.id)}
                      disabled={loading}
                      className="accent-[#006a37] w-4 h-4 shrink-0"
                    />
                    <span className="text-sm text-[#1a1c1c] font-black" style={{ fontFamily: HL }}>
                      {p.name}
                    </span>
                    {p.nickname && (
                      <span className="text-[10px] text-[#5f5e5e]">&quot;{p.nickname}&quot;</span>
                    )}
                  </label>
                ))}
              </div>
            </div>

            {sharedFields}

            {/* Progress */}
            {progress && (
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-[#5f5e5e] font-bold" style={{ fontFamily: HL }}>
                  <span>Procesando…</span>
                  <span>{progress.done}/{progress.total}</span>
                </div>
                <div className="w-full bg-[#eeeeee] rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-[#006a37] h-full rounded-full transition-all duration-200"
                    style={{ width: `${(progress.done / progress.total) * 100}%` }}
                  />
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs text-[#93000a] bg-[#ffdad6] rounded-xl px-3 py-2" style={{ fontFamily: HL }}>
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || noneChecked}
              className="w-full bg-[#006a37] hover:bg-[#008647] text-white text-xs font-black uppercase tracking-wider py-3 rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              style={{ fontFamily: HL }}
            >
              {loading ? (
                <>
                  <svg
                    className="animate-spin"
                    xmlns="http://www.w3.org/2000/svg"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                  </svg>
                  Procesando…
                </>
              ) : (
                <>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <line x1="12" x2="12" y1="5" y2="19" />
                    <line x1="5" x2="19" y1="12" y2="12" />
                  </svg>
                  Añadir a {checkedPlayers.size} jugador{checkedPlayers.size !== 1 ? 'es' : ''}
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}

// ─── Main client component ────────────────────────────────────────────────────

export default function PagosClient({ data }: { data: PagosPageData }) {
  const {
    players,
    totalCollected,
    totalOwed,
    paidPct,
    debtorsCount,
    copaMatchCount,
    extraParaAsados,
    isAdmin,
  } = data

  const router = useRouter()
  const [modalOpen, setModalOpen] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [fichajeTogglingId, setFichajeTogglingId] = useState<string | null>(null)
  const [apertura1TogglingId, setApertura1TogglingId] = useState<string | null>(null)
  const [apertura2TogglingId, setApertura2TogglingId] = useState<string | null>(null)
  const [expandedPlayerId, setExpandedPlayerId] = useState<string | null>(null)

  const currentMonth = new Date().toISOString().slice(0, 7)

  function handleSuccess() {
    router.refresh()
  }

  // ── Toggle cuota paid status ───────────────────────────────────────────────

  const setCuotaPaid = useCallback(
    async (player: PlayerWithPayments, paid: boolean) => {
      if (togglingId) return
      setTogglingId(player.id)
      try {
        if (player.copaPayment) {
          const res = await fetch(`/api/payments/${player.copaPayment.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paid }),
          })
          if (!res.ok) {
            console.error('Error updating payment', await res.text())
          }
        } else {
          const res = await fetch('/api/payments', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              player_id: player.id,
              month: currentMonth,
              amount: player.cuotaCopa,
              paid,
              payment_type: 'cuota_copa',
              notes: 'Copa de Verano',
            }),
          })
          if (!res.ok) {
            console.error('Error creating copa payment', await res.text())
          }
        }
        router.refresh()
      } finally {
        setTogglingId(null)
      }
    },
    [togglingId, router, currentMonth],
  )

  const toggleCuotaPaid = useCallback(
    async (player: PlayerWithPayments) => {
      await setCuotaPaid(player, !(player.copaPayment?.paid ?? false))
    },
    [setCuotaPaid],
  )

  const setFichajePaid = useCallback(
    async (player: PlayerWithPayments, paid: boolean) => {
      if (fichajeTogglingId) return
      setFichajeTogglingId(player.id)
      try {
        const res = await fetch(`/api/players/${player.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fichaje_pago: paid }),
        })
        if (!res.ok) {
          console.error('Error updating fichaje', await res.text())
        }
        router.refresh()
      } finally {
        setFichajeTogglingId(null)
      }
    },
    [fichajeTogglingId, router],
  )

  // ── Toggle apertura installment paid status ───────────────────────────────

  const setApertura1Paid = useCallback(async (player: PlayerWithPayments, paid: boolean) => {
    if (apertura1TogglingId) return
    setApertura1TogglingId(player.id)
    try {
      if (player.aperturaPayment1) {
        await fetch(`/api/payments/${player.aperturaPayment1.id}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paid }),
        })
      } else {
        await fetch('/api/payments', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ player_id: player.id, month: new Date().toISOString().slice(0, 7), amount: player.aperturaCuota1, paid, payment_type: 'cuota_apertura_1', notes: 'Apertura 1/2' }),
        })
      }
      router.refresh()
    } finally { setApertura1TogglingId(null) }
  }, [apertura1TogglingId, router])

  const setApertura2Paid = useCallback(async (player: PlayerWithPayments, paid: boolean) => {
    if (apertura2TogglingId) return
    setApertura2TogglingId(player.id)
    try {
      if (player.aperturaPayment2) {
        await fetch(`/api/payments/${player.aperturaPayment2.id}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paid }),
        })
      } else {
        await fetch('/api/payments', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ player_id: player.id, month: new Date().toISOString().slice(0, 7), amount: player.aperturaCuota2, paid, payment_type: 'cuota_apertura_2', notes: 'Apertura 2/2' }),
        })
      }
      router.refresh()
    } finally { setApertura2TogglingId(null) }
  }, [apertura2TogglingId, router])

  const extraPositive = extraParaAsados > 0

  return (
    <div className="space-y-8 pb-8">

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span
            className="text-xs font-bold uppercase tracking-[0.2em] text-[#006a37]"
            style={{ fontFamily: HL }}
          >
            Finanzas del Club
          </span>
          <h1
            className="text-4xl md:text-5xl font-black tracking-tighter text-[#1a1c1c] mt-1"
            style={{ fontFamily: HL }}
          >
            Gestión de <span className="text-[#006a37]">Cuotas</span>
          </h1>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {/* Copa info pill */}
          <div className="bg-white rounded-2xl px-4 py-3 shadow-sm flex items-center gap-3">
            <div className="w-9 h-9 bg-[#87faaa] rounded-full flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#00210d" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/>
                <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/>
                <path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/>
                <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/>
                <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>
              </svg>
            </div>
            <div>
              <p className="text-[10px] font-black text-[#5f5e5e] uppercase tracking-widest" style={{ fontFamily: HL }}>
                Copa de Verano
              </p>
              <p className="text-base font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
                {copaMatchCount} partidos
              </p>
            </div>
          </div>

          {/* Export buttons */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => exportToCSV(players)}
              title="Exportar CSV"
              className="flex items-center gap-1.5 bg-white border border-[#eeeeee] hover:bg-[#f3f3f3] text-[#5f5e5e] text-[10px] font-black uppercase tracking-wider px-3 py-2.5 rounded-xl transition-colors shadow-sm"
              style={{ fontFamily: HL }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>
              </svg>
              CSV
            </button>
            <button
              onClick={() => exportToXLSX(players)}
              title="Exportar XLSX"
              className="flex items-center gap-1.5 bg-white border border-[#eeeeee] hover:bg-[#f3f3f3] text-[#5f5e5e] text-[10px] font-black uppercase tracking-wider px-3 py-2.5 rounded-xl transition-colors shadow-sm"
              style={{ fontFamily: HL }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
              </svg>
              XLSX
            </button>
            <button
              onClick={() => exportToPDF(players)}
              title="Exportar PDF"
              className="flex items-center gap-1.5 bg-white border border-[#eeeeee] hover:bg-[#f3f3f3] text-[#5f5e5e] text-[10px] font-black uppercase tracking-wider px-3 py-2.5 rounded-xl transition-colors shadow-sm"
              style={{ fontFamily: HL }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/><polyline points="10 9 9 9 8 9"/>
              </svg>
              PDF
            </button>
          </div>

          {/* Añadir pagos button */}
          <button
            onClick={() => setModalOpen(true)}
            className="flex items-center gap-2 bg-[#006a37] hover:bg-[#008647] text-white text-xs font-black uppercase tracking-wider px-5 py-2.5 rounded-xl transition-colors shadow-sm"
            style={{ fontFamily: HL }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" x2="12" y1="5" y2="19"/><line x1="5" x2="19" y1="12" y2="12"/>
            </svg>
            Añadir pagos
          </button>
        </div>
      </div>

      {/* Stats bento — 5 cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">

        {/* Recaudado */}
        <div className="bg-white rounded-2xl p-5 shadow-sm">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#006a37" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mb-3">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
          <p className="text-[10px] text-[#5f5e5e] font-black uppercase tracking-widest mb-1" style={{ fontFamily: HL }}>
            Recaudado
          </p>
          <p className="text-2xl font-black text-[#006a37]" style={{ fontFamily: HL }}>
            ${totalCollected.toLocaleString()}
          </p>
          <p className="text-[10px] text-[#5f5e5e] mt-1">solo cuota cobrada</p>
        </div>

        {/* Pagos al día */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border-l-4 border-[#006a37]">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#006a37" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mb-3">
            <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
          </svg>
          <p className="text-[10px] text-[#5f5e5e] font-black uppercase tracking-widest mb-1" style={{ fontFamily: HL }}>
            Pagos al día
          </p>
          <p className="text-2xl font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
            {paidPct}%
          </p>
          <p className="text-[10px] text-[#5f5e5e] mt-1">vs costo de partidos</p>
        </div>

        {/* Pendientes */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border-l-4 border-[#ba1a1a]">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ba1a1a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mb-3">
            <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/>
            <path d="M12 9v4"/><path d="M12 17h.01"/>
          </svg>
          <p className="text-[10px] text-[#5f5e5e] font-black uppercase tracking-widest mb-1" style={{ fontFamily: HL }}>
            Pendientes
          </p>
          <p className="text-2xl font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
            {debtorsCount}
          </p>
          <p className="text-[10px] text-[#5f5e5e] mt-1">jugadores con cuota actual pendiente</p>
        </div>

        {/* Por cobrar */}
        <div className="bg-[#1a1c1c] rounded-2xl p-5 shadow-sm">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#87faaa" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mb-3">
            <line x1="12" x2="12" y1="2" y2="22"/>
            <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
          </svg>
          <p className="text-[10px] text-white/60 font-black uppercase tracking-widest mb-1" style={{ fontFamily: HL }}>
            Por cobrar
          </p>
          <p className="text-2xl font-black text-white" style={{ fontFamily: HL }}>
            ${totalOwed.toLocaleString()}
          </p>
          <p className="text-[10px] text-white/40 mt-1">faltante para cubrir partidos</p>
        </div>

        {/* Extra para asados */}
        <div
          className={`rounded-2xl p-5 shadow-sm col-span-2 md:col-span-1 ${
            extraPositive ? 'bg-[#006a37]' : 'bg-[#f3f3f3]'
          }`}
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={extraPositive ? '#87faaa' : '#5f5e5e'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mb-3">
            <path d="M12 22c4.97 0 9-2.69 9-6V4l-9 2-9-2v12c0 3.31 4.03 6 9 6Z"/>
            <path d="M12 6v16"/>
          </svg>
          <p
            className={`text-[10px] font-black uppercase tracking-widest mb-1 ${
              extraPositive ? 'text-white/70' : 'text-[#5f5e5e]'
            }`}
            style={{ fontFamily: HL }}
          >
            Extra para asados
          </p>
          <p
            className={`text-2xl font-black ${extraPositive ? 'text-white' : 'text-[#5f5e5e]'}`}
            style={{ fontFamily: HL }}
          >
            ${Math.abs(extraParaAsados).toLocaleString()}
          </p>
          <p
            className={`text-[10px] mt-1 ${extraPositive ? 'text-white/50' : 'text-[#9e9e9e]'}`}
          >
            {extraPositive ? 'recaudado por encima del costo' : 'sin excedente aún'}
          </p>
        </div>
      </div>

      {/* Formula explainer */}
      <div className="bg-white rounded-2xl p-5 shadow-sm flex flex-wrap gap-4 items-center">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-[#eeeeee] rounded-lg flex items-center justify-center">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1a1c1c" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10"/>
              <path d="M12 16v-4"/><path d="M12 8h.01"/>
            </svg>
          </div>
          <p className="text-xs text-[#5f5e5e]" style={{ fontFamily: HL }}>
            <span className="font-black text-[#1a1c1c]">Fórmula cuota:</span>{' '}
            $400 fija + (partidos jugados × $185) · Exentos: solo variable
          </p>
        </div>
        <div className="h-4 w-px bg-[#eeeeee] hidden md:block" />
        <p className="text-xs text-[#5f5e5e]" style={{ fontFamily: HL }}>
          <span className="font-black text-[#1a1c1c]">Ej. 5 PJ:</span>{' '}
          $400 + (5 × $185) = $1,325
        </p>
        <div className="h-4 w-px bg-[#eeeeee] hidden md:block" />
        <p className="text-xs text-[#5f5e5e]" style={{ fontFamily: HL }}>
          <span className="font-black text-[#1a1c1c]">Costo por partido:</span>{' '}
          $3,500 total
        </p>
      </div>

      {/* Payments table */}
      {players.length > 0 ? (
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr
                  className="bg-[#f3f3f3] text-[#5f5e5e] text-[10px] uppercase font-black tracking-widest border-b border-[#eeeeee]"
                  style={{ fontFamily: HL }}
                >
                  <th className="px-6 py-4 sticky left-0 bg-[#f3f3f3] z-10">Jugador</th>
                  <th className="px-5 py-4 text-center">Detalle</th>
                  <th className="px-5 py-4 text-center">Fichaje</th>
                  <th className="px-5 py-4 text-center whitespace-nowrap">
                    Cuota Copa de Verano
                  </th>
                  <th className="px-5 py-4 text-center whitespace-nowrap">Apertura 1/2</th>
                  <th className="px-5 py-4 text-center whitespace-nowrap">Apertura 2/2</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f3f3f3]">
                {players.map((player) => {
                  const isExpanded = expandedPlayerId === player.id
                  const columnCount = 6

                  return (
                    <Fragment key={player.id}>
                      <tr className="hover:bg-[#f9f9f9] transition-colors">
                        <td className="px-6 py-4 sticky left-0 bg-white">
                          <div className="flex items-center gap-3">
                            <Avatar player={player} />
                            <div>
                              <p
                                className="font-black text-sm text-[#1a1c1c] whitespace-nowrap"
                                style={{ fontFamily: HL }}
                              >
                                {player.name}
                              </p>
                              {player.nickname && (
                                <p className="text-[10px] text-[#5f5e5e]">&quot;{player.nickname}&quot;</p>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="px-5 py-4 text-center">
                          <button
                            type="button"
                            onClick={() => setExpandedPlayerId(isExpanded ? null : player.id)}
                            className={`text-[10px] font-black uppercase tracking-wider px-3 py-1.5 rounded-full transition-colors ${
                              isExpanded
                                ? 'bg-[#1a1c1c] text-white'
                                : 'bg-[#f3f3f3] text-[#5f5e5e] hover:bg-[#e9e9e9]'
                            }`}
                            style={{ fontFamily: HL }}
                          >
                            {isExpanded ? 'Ocultar' : 'Ver desglose'}
                          </button>
                        </td>

                        <td className="px-5 py-4 text-center">
                          <FichajeBadge
                            paid={player.fichaje_pago}
                            onToggle={isAdmin ? () => setFichajePaid(player, !player.fichaje_pago) : undefined}
                            toggling={fichajeTogglingId === player.id}
                          />
                        </td>

                        <td className="px-5 py-4 text-center">
                          <CuotaBadge
                            player={player}
                            onToggle={isAdmin ? toggleCuotaPaid : undefined}
                            toggling={togglingId === player.id}
                          />
                          <div
                            className="text-[9px] text-[#9e9e9e] mt-1"
                            style={{ fontFamily: HL }}
                          >
                            {player.copaMatchesPlayed} PJ
                          </div>
                        </td>

                        {/* Apertura 1/2 */}
                        <td className="px-5 py-4 text-center">
                          <AperturaBadge
                            cuota={player.aperturaCuota1}
                            matchesPlayed={player.aperturaMatchesPlayed1}
                            exento={player.aperturaExento}
                            payment={player.aperturaPayment1}
                            onToggle={isAdmin ? (paid) => setApertura1Paid(player, paid) : undefined}
                            toggling={apertura1TogglingId === player.id}
                          />
                        </td>

                        {/* Apertura 2/2 */}
                        <td className="px-5 py-4 text-center">
                          <AperturaBadge
                            cuota={player.aperturaCuota2}
                            matchesPlayed={player.aperturaMatchesPlayed2}
                            exento={player.aperturaExento}
                            payment={player.aperturaPayment2}
                            onToggle={isAdmin ? (paid) => setApertura2Paid(player, paid) : undefined}
                            toggling={apertura2TogglingId === player.id}
                          />
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-[#fcfcfc]">
                          <td colSpan={columnCount} className="px-6 py-5 border-t border-[#f0f0f0]">
                            <PaymentBreakdownCard
                              player={player}
                              isAdmin={isAdmin}
                              cuotaToggling={togglingId === player.id}
                              fichajeToggling={fichajeTogglingId === player.id}
                              onSetCuotaPaid={setCuotaPaid}
                              onSetFichajePaid={setFichajePaid}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="text-center py-16 bg-white rounded-2xl shadow-sm">
          <div className="w-14 h-14 bg-[#eeeeee] rounded-full flex items-center justify-center mx-auto mb-4">
            <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#5f5e5e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect width="20" height="14" x="2" y="5" rx="2"/>
              <line x1="2" x2="22" y1="10" y2="10"/>
            </svg>
          </div>
          <p className="font-black text-[#1a1c1c] mb-1" style={{ fontFamily: HL }}>
            Sin registros de pagos aún
          </p>
          <p className="text-sm text-[#5f5e5e]">
            Los pagos se registran por WhatsApp o desde el panel admin
          </p>
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <AnadirPagosModal
          players={players}
          onClose={() => setModalOpen(false)}
          onSuccess={handleSuccess}
        />
      )}
    </div>
  )
}
