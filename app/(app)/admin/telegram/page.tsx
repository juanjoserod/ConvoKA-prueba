import { headers } from 'next/headers'

const HL = 'Space Grotesk, sans-serif'

function StatusBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
        ok ? 'bg-[#87faaa]/30 text-[#006a37]' : 'bg-[#ffdad6] text-[#ba1a1a]'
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
      <div
        className="shrink-0 w-8 h-8 rounded-full bg-[#006a37] text-white flex items-center justify-center text-sm font-black"
        style={{ fontFamily: HL }}
      >
        {n}
      </div>
      <div className="flex-1 pb-6 border-b border-[#eeeeee] last:border-0">
        <p className="text-[#1a1c1c] font-bold text-sm mb-2" style={{ fontFamily: HL }}>
          {title}
        </p>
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

function EnvRow({ name, configured, description }: { name: string; configured: boolean; description: string }) {
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-[#eeeeee] last:border-0">
      <code className="shrink-0 text-xs font-mono text-[#006a37] bg-[#87faaa]/20 px-2 py-0.5 rounded font-bold">
        {name}
      </code>
      <p className="text-sm text-[#5f5e5e]">{configured ? '✓ Configurado' : description}</p>
    </div>
  )
}

export default async function TelegramAdminPage() {
  const headersList = await headers()
  const host = headersList.get('host') ?? 'tu-dominio.vercel.app'
  const proto = host.startsWith('localhost') ? 'http' : 'https'
  const webhookUrl = `${proto}://${host}/api/telegram/webhook`

  const envVars = {
    TELEGRAM_BOT_TOKEN: !!process.env.TELEGRAM_BOT_TOKEN,
    TELEGRAM_ADMIN_IDS: !!process.env.TELEGRAM_ADMIN_IDS,
  }
  const allConfigured = Object.values(envVars).every(Boolean)

  return (
    <div className="min-h-screen bg-[#f9f9f9]">
      <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">

        {/* Header */}
        <div>
          <h1 className="text-2xl font-black text-[#1a1c1c]" style={{ fontFamily: HL }}>
            Telegram Bot
          </h1>
          <p className="text-[#5f5e5e] text-sm mt-1">
            Gestión del club por Telegram — jugadores, pagos, partidos y más.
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
          <div>
            <EnvRow
              name="TELEGRAM_BOT_TOKEN"
              configured={envVars.TELEGRAM_BOT_TOKEN}
              description="Token del bot — lo obtenés de @BotFather"
            />
            <EnvRow
              name="TELEGRAM_ADMIN_IDS"
              configured={envVars.TELEGRAM_ADMIN_IDS}
              description="IDs numéricos de Telegram autorizados (ej. 123456789,987654321)"
            />
          </div>
        </div>

        {/* Webhook URL */}
        <div className="bg-white border border-[#eeeeee] rounded-2xl p-5">
          <p className="font-bold text-[#1a1c1c] text-sm mb-3" style={{ fontFamily: HL }}>
            URL del Webhook
          </p>
          <div className="bg-[#f4f4f4] border border-[#eeeeee] rounded-xl px-4 py-3">
            <code className="text-sm text-[#1a1c1c] font-mono break-all">{webhookUrl}</code>
          </div>
          <p className="text-xs text-[#5f5e5e] mt-2">
            Registrá esta URL en Telegram con el comando de la API que se muestra más abajo.
          </p>
        </div>

        {/* Setup steps */}
        <div className="bg-white border border-[#eeeeee] rounded-2xl p-5">
          <p className="font-bold text-[#1a1c1c] text-sm mb-5" style={{ fontFamily: HL }}>
            Configuración paso a paso
          </p>
          <div className="space-y-0">

            <Step n={1} title="Crear el bot con @BotFather">
              <p>Abrí Telegram y buscá <strong>@BotFather</strong>.</p>
              <p>Mandá el comando <Code>/newbot</Code> y seguí las instrucciones:</p>
              <ul className="list-disc list-inside mt-1 space-y-1">
                <li>Nombre del bot: ej. <em>Mi Club</em></li>
                <li>Username: ej. <em>miclub_bot</em> (debe terminar en <em>_bot</em>)</li>
              </ul>
              <p className="mt-1.5">
                BotFather te da un token con este formato: <Code>123456789:AAF...</Code> — ese es tu <Code>TELEGRAM_BOT_TOKEN</Code>.
              </p>
            </Step>

            <Step n={2} title="Obtener tu Telegram ID">
              <p>Para saber tu ID numérico de Telegram, mandá un mensaje a <strong>@userinfobot</strong>.</p>
              <p>Te responde con tu ID, ej: <Code>123456789</Code></p>
              <p className="mt-1.5">Si hay más de un admin, repetí el proceso y separalos por coma.</p>
            </Step>

            <Step n={3} title="Agregar variables de entorno">
              <p>En tu plataforma de deploy (Vercel, Railway, etc.) agregá:</p>
              <div className="mt-2 bg-[#f4f4f4] rounded-xl p-3 font-mono text-xs space-y-1 text-[#1a1c1c]">
                <p>TELEGRAM_BOT_TOKEN=<em>123456789:AAF...</em></p>
                <p>TELEGRAM_ADMIN_IDS=<em>123456789,987654321</em></p>
              </div>
              <p className="mt-1.5">Después hacé un <strong>redeploy</strong> para que tome los nuevos valores.</p>
            </Step>

            <Step n={4} title="Registrar el webhook">
              <p>Una vez deployada la app, abrí esta URL en el navegador (reemplazando con tu token y dominio):</p>
              <div className="mt-2 bg-[#f4f4f4] rounded-xl p-3 font-mono text-xs text-[#1a1c1c] break-all">
                {`https://api.telegram.org/bot`}<em>TU_TOKEN</em>{`/setWebhook?url=${webhookUrl}`}
              </div>
              <p className="mt-1.5">
                Si todo está bien, Telegram responde: <Code>{`{"ok":true}`}</Code>
              </p>
            </Step>

            <Step n={5} title="Probar el bot">
              <p>Buscá tu bot en Telegram por el username que elegiste y mandá:</p>
              <div className="mt-1.5 bg-[#f4f4f4] rounded-xl px-3 py-2 font-mono text-xs text-[#1a1c1c]">
                ayuda
              </div>
              <p className="mt-1.5">El bot debería responder con la lista de comandos disponibles.</p>
            </Step>

          </div>
        </div>

        {/* Commands */}
        <div className="bg-white border border-[#eeeeee] rounded-2xl p-5">
          <p className="font-bold text-[#1a1c1c] text-sm mb-4" style={{ fontFamily: HL }}>
            Comandos disponibles
          </p>
          <div className="space-y-3">
            {[
              {
                title: 'Importar jugador',
                example: 'Nombre y apellido: Juan Pérez\nPosición: Delantero\nDorsal: 9',
              },
              {
                title: 'Registrar pago',
                example: '"El Tuqui pagó la cuota de marzo"\n"Pago pendiente: Rodríguez, 2026-04"',
              },
              {
                title: 'Resultado de partido',
                example: '"Resultado: 2-1 vs Atlético Sur"\n"Ganamos 3-0 a Nacional"',
              },
              {
                title: 'Consultas',
                example: '"Próximo partido"\n"Cuántos jugadores hay"\n"Pagos pendientes"',
              },
              {
                title: 'Ayuda',
                example: 'ayuda',
              },
            ].map(({ title, example }) => (
              <div key={title} className="border border-[#eeeeee] rounded-xl p-4">
                <p className="font-bold text-[#1a1c1c] text-sm mb-2" style={{ fontFamily: HL }}>
                  {title}
                </p>
                <pre className="bg-[#f4f4f4] rounded-lg px-3 py-2 text-xs text-[#1a1c1c] font-mono whitespace-pre-wrap">
                  {example}
                </pre>
              </div>
            ))}
          </div>
        </div>

        {/* Security note */}
        <div className="bg-[#87faaa]/20 border border-[#006a37]/20 rounded-2xl p-4">
          <p className="text-sm text-[#006a37] font-bold mb-1" style={{ fontFamily: HL }}>
            Nota de seguridad
          </p>
          <p className="text-sm text-[#1a1c1c]">
            Solo los IDs en <Code>TELEGRAM_ADMIN_IDS</Code> pueden usar el bot.
            Cualquier otro usuario recibe un mensaje de acceso denegado.
          </p>
        </div>

      </div>
    </div>
  )
}
