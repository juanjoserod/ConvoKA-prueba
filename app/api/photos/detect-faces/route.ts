import { NextResponse } from 'next/server'
import { requireAdmin, internalError } from '@/lib/security'
import { exec } from 'child_process'
import path from 'path'

const TIMEOUT_MS = 10 * 60 * 1000 // 10 minutes

export async function POST(request: Request) {
  try {
    const { errorResponse } = await requireAdmin()
    if (errorResponse) return errorResponse

    let body: { match_id?: string; all?: boolean; replace?: boolean } = {}
    try { body = await request.json() } catch { /* ok */ }

    const scriptPath = path.join(process.cwd(), 'scripts', 'detect_faces.py')

    // Build args
    const args: string[] = []
    if (body.match_id) {
      args.push('--match-id', body.match_id)
    } else {
      args.push(body.all ? '--all' : '--unprocessed')
    }
    if (body.replace) args.push('--replace-face-tags')

    const cmd = `python3 "${scriptPath}" ${args.join(' ')}`

    const result = await new Promise<{ stdout: string; stderr: string; code: number }>((resolve) => {
      const timer = setTimeout(() => {
        resolve({ stdout: '', stderr: 'Timeout: el script tardó más de 10 minutos', code: 1 })
      }, TIMEOUT_MS)

      exec(
        cmd,
        {
          env: { ...process.env },
          maxBuffer: 10 * 1024 * 1024, // 10 MB
          timeout: TIMEOUT_MS,
        },
        (err, stdout, stderr) => {
          clearTimeout(timer)
          resolve({ stdout, stderr, code: err?.code ?? 0 })
        },
      )
    })

    // Parse summary from Python output
    const text = result.stdout + result.stderr
    const savedMatch = text.match(/Asociaciones[^:]*:\s*(\d+)/i)
    const saved = savedMatch ? parseInt(savedMatch[1]) : 0
    const photosMatch = text.match(/Fotos objetivo:\s*(\d+)/i)
    const photos = photosMatch ? parseInt(photosMatch[1]) : 0

    if (result.code !== 0) {
      const errorText = result.stderr || result.stdout

      // Dependency not installed
      if (errorText.includes("falta la librería 'face_recognition'") || errorText.includes('face_recognition')) {
        return NextResponse.json({
          error: 'face_recognition no está instalado. Ejecutá: pip install face_recognition pillow',
          output: errorText.slice(-1000),
        }, { status: 500 })
      }

      // Python not found
      if (errorText.includes('ENOENT') || errorText.includes('python3: command not found')) {
        return NextResponse.json({
          error: 'python3 no encontrado. Asegurate de tener Python 3 instalado.',
          output: errorText.slice(-500),
        }, { status: 500 })
      }

      return NextResponse.json({
        error: `El script terminó con error (código ${result.code})`,
        output: errorText.slice(-2000),
      }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      photos_processed: photos,
      associations_saved: saved,
      output: text.slice(-3000),
    })
  } catch (err) {
    return internalError(err)
  }
}
