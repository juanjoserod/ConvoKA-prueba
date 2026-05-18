import { headers } from 'next/headers'

const HL = 'Space Grotesk, sans-serif'

function StatusBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
        ok
          ? 'bg-[#87faaa]/30 text-[#006a37]'
          : 'bg-[#ffdad6] text-[#ba1a1a]'
      }`}
      style={{ fontFamily: HL }}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${ok ? 'bg-[#006a37]' : 'bg-[#ba1a1a]'}`} />
      {label}
    </span>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4">
      <div className="shrink-0 w-8 h-8 rounded-full bg-[#006a37] text-white flex items-center justify-center text-sm font-black" style={{ fontFamily: HL }}>
        {n}
      </div>
      <div className="flex-1 pb-6 border-b border-[#eeeeee] last:border-0">
        <p className="text-[#1a1c1c] font-bold text-sm mb-2" style={{ fontFamily: HL }}>{title}</p>
        <div className="text-sm text-[#5f5e5e] space-y-1.5">{children}</div>
      </div>
    </div>
  )
}

function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="bg-[#f4f4f4] border border-[#eeeeee] rounded px-1.5 py-0.5 text-[#1a1c1c] text-xs font-mono">
      {children}
    </code>
  )
}

function EnvRow({ name, description }: { name: string; description: string }) {
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-[#eeeeee] last:border-0">
      <code className="shrink-0 text-xs font-mono text-[#006a37] bg-[#87faaa]/20 px-2 py-0.5 rounded font-bold">
        {name}
      </code>
      <p className="text-sm text-[#5f5e5e]">{description}</p>
    </div>
  )
}

export default async function WhatsAppAdminPage() {
  const headersList = await headers()
  const host = headersList.get('host') ?? 'tu-dominio.vercel.app'
  const proto = host.startsWith('localhost') ? 'http' : 'https'
  const webhookUrl = `${proto}://${host}/api/whatsapp/webhook`

  const envVars = {
    WHATSAPP_PHONE_NUMBER_ID: !!process.env.WHATSAPP_PHONE_NUMBER_ID,
    WHATSAPP_ACCESS_TOKEN: !!process.env.WHATSAPP_ACCESS_TOKEN,
    WHATSAPP_VERIFY_TOKEN: !!process.env.WHATSAPP_VERIFY_TOKEN,
    WHATSAPP_ADMIN_NUMBERS: !!process.env.WHATSAPP_ADMIN_NUMBERS,
  }
  const allConfigured = Object.values(envVars).every(Boolean)

  return (
    <div className="min-h-screen bg-[#f9f9f9]">
      <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">

        {/* Header */}
        <div>
          <h1 className="text-2xl font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
            WhatsApp Bot
          </h1>
          <p className="text-[#5f5e5e] text-sm mt-1">
            Gestión del club por WhatsApp — jugadores, pagos, partidos y más.
          </p>
        </div>

        {/* Status */}
        <div className="bg-white border border-[#eeeeee] rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <p className="font-bold text-[#1a1c1c] text-sm" style={{ fontFamily: HL }}>
              Estado de configuración
            </p>
            <StatusBadge ok={allConfigured} label={allConfigured ? 'Listo' : 'Pendiente'} />
          </div>
          <div className="space-y-0">
            <EnvRow name="WHATSAPP_PHONE_NUMBER_ID" description={envVars.WHATSAPP_PHONE_NUMBER_ID ? '✓ Configurado' : 'No encontrado — ID del número de teléfono de Meta'} />
            <EnvRow name="WHATSAPP_ACCESS_TOKEN" description={envVars.WHATSAPP_ACCESS_TOKEN ? '✓ Configurado' : 'No encontrado — Token de acceso de la app de Meta'} />
            <EnvRow name="WHATSAPP_VERIFY_TOKEN" description={envVars.WHATSAPP_VERIFY_TOKEN ? '✓ Configurado' : 'No encontrado — Cadena secreta para verificar el webhook'} />
            <EnvRow name="WHATSAPP_ADMIN_NUMBERS" description={envVars.WHATSAPP_ADMIN_NUMBERS ? '✓ Configurado' : 'No encontrado — Números habilitados (ej. 59899123456,59891987654)'} />
          </div>
        </div>

        {/* Webhook URL */}
        <div className="bg-white border border-[#eeeeee] rounded-2xl p-5">
          <p className="font-bold text-[#1a1c1c] text-sm mb-3" style={{ fontFamily: HL }}>
            URL del Webhook
          </p>
          <div className="flex items-center gap-3 bg-[#f4f4f4] border border-[#eeeeee] rounded-xl px-4 py-3">
            <code className="flex-1 text-sm text-[#1a1c1c] font-mono break-all">
              {webhookUrl}
            </code>
          </div>
          <p className="text-xs text-[#5f5e5e] mt-2">
            Pegá esta URL en la configuración del webhook de Meta para WhatsApp Business.
          </p>
        </div>

        {/* Setup steps */}
        <div className="bg-white border border-[#eeeeee] rounded-2xl p-5">
          <p className="font-bold text-[#1a1c1c] text-sm mb-5" style={{ fontFamily: HL }}>
            Configuración paso a paso
          </p>
          <div className="space-y-0">
            <Step n={1} title="Crear app en Meta for Developers">
              <p>Ingresá a <strong>developers.facebook.com</strong> y creá una nueva app de tipo <strong>Business</strong>.</p>
              <p>Agregá el producto <strong>WhatsApp</strong> a la app.</p>
            </Step>

            <Step n={2} title="Obtener credenciales">
              <p>En <strong>WhatsApp → Configuración de la API</strong> copiá:</p>
              <ul className="mt-1 space-y-1 list-disc list-inside">
                <li><Code>WHATSAPP_PHONE_NUMBER_ID</Code> — ID del número de prueba o producción</li>
                <li><Code>WHATSAPP_ACCESS_TOKEN</Code> — Token temporal (o permanente con una app de sistema)</li>
              </ul>
            </Step>

            <Step n={3} title="Configurar el webhook">
              <p>En <strong>WhatsApp → Configuración → Webhooks</strong>, pegá:</p>
              <ul className="mt-1 space-y-1 list-disc list-inside">
                <li><strong>URL de devolución de llamada:</strong> <Code>{webhookUrl}</Code></li>
                <li><strong>Token de verificación:</strong> la cadena que elijas (ej. <Code>miclub_secret_YYYY</Code>)</li>
              </ul>
              <p className="mt-1.5">Suscribite al evento <Code>messages</Code>.</p>
            </Step>

            <Step n={4} title="Agregar variables de entorno">
              <p>En tu plataforma de deploy (Vercel, Railway, etc.) agregá:</p>
              <div className="mt-2 bg-[#f4f4f4] rounded-xl p-3 font-mono text-xs space-y-1 text-[#1a1c1c]">
                <p>WHATSAPP_PHONE_NUMBER_ID=<em>tu_phone_number_id</em></p>
                <p>WHATSAPP_ACCESS_TOKEN=<em>tu_access_token</em></p>
                <p>WHATSAPP_VERIFY_TOKEN=<em>tu_verify_token</em></p>
                <p>WHATSAPP_ADMIN_NUMBERS=<em>59899123456,59891987654</em></p>
              </div>
              <p className="mt-1.5">
                Los números deben estar en formato internacional sin <Code>+</Code> ni espacios.
              </p>
            </Step>

            <Step n={5} title="Autorizar número de producción (opcional)">
              <p>El número de prueba de Meta solo funciona con destinatarios autorizados. Para producción, solicitá acceso a la API de WhatsApp Business en Meta.</p>
            </Step>
          </div>
        </div>

        {/* Commands reference */}
        <div className="bg-white border border-[#eeeeee] rounded-2xl p-5">
          <p className="font-bold text-[#1a1c1c] text-sm mb-4" style={{ fontFamily: HL }}>
            Comandos disponibles
          </p>
          <div className="space-y-3">
            {[
              {
                title: 'Importar jugador',
                desc: 'Pegá directamente el formulario de Liga PRO con los datos del jugador.',
                example: 'Nombre y apellido: Juan Pérez\nPosición: Delantero\nDorsal: 9\n...',
              },
              {
                title: 'Registrar pago',
                desc: 'Indicá el jugador, mes y si pagó o está pendiente.',
                example: '"El Tuqui pagó la cuota de marzo"\n"Pago pendiente: Rodríguez, 2026-04"',
              },
              {
                title: 'Resultado de partido',
                desc: 'Ingresá el marcador y el rival para actualizar el partido pendiente.',
                example: '"Resultado: 2-1 vs Atlético Sur"\n"Ganamos 3-0 a Nacional"',
              },
              {
                title: 'Consultas',
                desc: 'Preguntá sobre el próximo partido, jugadores o pagos pendientes.',
                example: '"Próximo partido"\n"Cuántos jugadores hay"\n"Pagos pendientes"',
              },
              {
                title: 'Ayuda',
                desc: 'Mostrá la lista de comandos en WhatsApp.',
                example: '"ayuda" o "help"',
              },
            ].map(({ title, desc, example }) => (
              <div key={title} className="border border-[#eeeeee] rounded-xl p-4">
                <p className="font-bold text-[#1a1c1c] text-sm mb-1" style={{ fontFamily: HL }}>
                  {title}
                </p>
                <p className="text-xs text-[#5f5e5e] mb-2">{desc}</p>
                <pre className="bg-[#f4f4f4] rounded-lg px-3 py-2 text-xs text-[#1a1c1c] font-mono whitespace-pre-wrap">
                  {example}
                </pre>
              </div>
            ))}
          </div>
        </div>

        {/* Note */}
        <div className="bg-[#87faaa]/20 border border-[#006a37]/20 rounded-2xl p-4">
          <p className="text-sm text-[#006a37] font-bold mb-1" style={{ fontFamily: HL }}>Nota de seguridad</p>
          <p className="text-sm text-[#1a1c1c]">
            Solo los números en <Code>WHATSAPP_ADMIN_NUMBERS</Code> pueden usar el bot.
            Cualquier otro número recibirá un mensaje de acceso denegado.
          </p>
        </div>

      </div>
    </div>
  )
}
