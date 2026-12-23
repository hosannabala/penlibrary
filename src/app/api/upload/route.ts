import { NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase'
import { requireAdmin } from '@/lib/server-auth'

// Admin-only cover upload. The file type is decided from magic bytes, not
// the client-supplied MIME type or filename. SVG is rejected outright
// (script-bearing XML in a public bucket is a stored-XSS vector).

const MAX_BYTES = 5 * 1024 * 1024

type DetectedImage = { ext: string; contentType: string }

function detectImage(buf: Buffer): DetectedImage | null {
  if (buf.length < 12) return null
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', contentType: 'image/jpeg' }
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return { ext: 'png', contentType: 'image/png' }
  }
  // GIF: "GIF8"
  if (buf.toString('ascii', 0, 4) === 'GIF8') {
    return { ext: 'gif', contentType: 'image/gif' }
  }
  // WebP: "RIFF" .... "WEBP"
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return { ext: 'webp', contentType: 'image/webp' }
  }
  // AVIF: .... "ftyp" ("avif" | "avis")
  if (
    buf.toString('ascii', 4, 8) === 'ftyp' &&
    ['avif', 'avis'].includes(buf.toString('ascii', 8, 12))
  ) {
    return { ext: 'avif', contentType: 'image/avif' }
  }
  return null
}

export async function POST(req: Request) {
  try {
    await requireAdmin()
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const formData = await req.formData()
    const file = formData.get('file') as File | null

    if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    if (file.size === 0) return NextResponse.json({ error: 'File is empty' }, { status: 400 })
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'File must be under 5 MB' }, { status: 400 })
    }
    if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
      return NextResponse.json({ error: 'SVG files are not allowed' }, { status: 400 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const detected = detectImage(buffer)
    if (!detected) {
      return NextResponse.json(
        { error: 'Only JPEG, PNG, GIF, WebP or AVIF images are allowed' },
        { status: 400 },
      )
    }

    const fileName = `${Date.now()}_${Math.random().toString(36).slice(2)}.${detected.ext}`
    const supabase = createServerClient()
    const { error: uploadError } = await supabase.storage
      .from('Covers')
      .upload(fileName, buffer, { contentType: detected.contentType, upsert: false })
    if (uploadError) throw uploadError

    const { data: { publicUrl } } = supabase.storage.from('Covers').getPublicUrl(fileName)
    return NextResponse.json({ url: publicUrl })
  } catch (error: any) {
    console.error('Upload error:', error)
    const msg = error?.message?.includes('Bucket not found')
      ? 'Storage bucket "Covers" not found. Create it in Supabase Dashboard → Storage → New Bucket (name: Covers, public: true).'
      : (error.message || 'Upload failed')
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
