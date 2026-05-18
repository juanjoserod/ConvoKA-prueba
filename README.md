# ConvoKA — Plataforma de gestión para clubes deportivos

Plataforma web completa para la gestión interna de clubes de fútbol y rugby. Construida con Next.js 15, Supabase y TypeScript.

## Funcionalidades

- **Dashboard** — próximo partido, últimos resultados, tabla de posiciones Liga PRO, noticias
- **Plantel** — ficha de cada jugador con foto, posición, dorsal, mutualista y más
- **Partidos** — historial de resultados con sincronización automática desde Liga PRO
- **Pagos / Cuotas** — control de cuotas mensuales, exportación a CSV/Excel/PDF
- **Galería** — galería de fotos con importación desde álbumes de Liga PRO, reconocimiento de dorsales por IA
- **Noticias** — publicación de noticias para los socios
- **Bot Telegram** — gestión por lenguaje natural (registrar pagos, partidos, consultas)
- **Bot WhatsApp** — integración con Meta Business API
- **Importación** — carga de jugadores desde texto de WhatsApp o directamente desde Liga PRO

## Stack

| Capa | Tecnología |
|---|---|
| Frontend | Next.js 15 (App Router), TypeScript, TailwindCSS |
| Backend | Next.js API Routes |
| Base de datos | Supabase (PostgreSQL + Auth + Storage) |
| IA | Anthropic Claude (detección de dorsales, parsing NLP) |
| Bots | Telegram Bot API, WhatsApp Cloud API |
| Liga | Liga PRO Uruguay (`api.ligapro.uy`) |

## Setup rápido

### 1. Clonar e instalar dependencias

```bash
git clone https://github.com/tu-usuario/ConvoKA-prueba.git
cd ConvoKA-prueba
npm install
```

### 2. Variables de entorno

```bash
cp .env.example .env.local
# Completar los valores en .env.local
```

Variables requeridas:
- `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` — de tu proyecto Supabase
- `SUPABASE_SERVICE_ROLE_KEY` — para operaciones de admin
- `ANTHROPIC_API_KEY` — para el bot y reconocimiento de fotos
- `CLUB_NAME` — nombre del club tal como aparece en Liga PRO
- `LIGAPRO_TEAM_ID` — ID del equipo en Liga PRO

### 3. Base de datos

Ejecutar los archivos SQL en Supabase → SQL Editor, en este orden:

1. `supabase-schema.sql`
2. `supabase-schema-v2.sql`
3. `supabase-migration-final.sql`
4. `supabase-migration-patch.sql`
5. `supabase-add-players-fields.sql`
6. `supabase-player-photos-bucket.sql`

### 4. Logo del club

Reemplazá `/public/club-logo.png` con el escudo de tu club.

### 5. Correr en local

```bash
npm run dev
```

Abrí [http://localhost:3000](http://localhost:3000).

## Bot de Telegram

Ver la guía completa en **Admin → Telegram** dentro de la app.

## Integración Liga PRO

Permite sincronizar partidos, posiciones y álbumes de fotos automáticamente desde `api.ligapro.uy`. Configurar `CLUB_NAME` y `LIGAPRO_TEAM_ID` con los valores de tu equipo en Liga PRO Uruguay.

## Licencia

MIT
