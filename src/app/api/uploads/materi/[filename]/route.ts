import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { readFile } from 'fs/promises'
import path from 'path'
import { stat } from 'fs/promises'
import { getUploadDir } from '@/lib/upload-path'

const UPLOAD_DIR = getUploadDir('materi')

// ============================================================================
// GET - serve materi file (PDF, DOCX, PPTX, gambar, dll)
// ----------------------------------------------------------------------------
// Security:
//   - Validate session (user harus login)
//   - path.basename untuk prevent path traversal
//   - File harus ada di UPLOAD_DIR (kalau tidak → 404)
// ============================================================================
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ filename: string }> },
) {
  try {
    const session = await getSession()
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { filename } = await params
    // Prevent path traversal — hanya ambil basename
    const safeName = path.basename(filename)
    const filePath = path.join(UPLOAD_DIR, safeName)

    // Cek file ada
    try {
      await stat(filePath)
    } catch {
      return NextResponse.json({ error: 'File tidak ditemukan' }, { status: 404 })
    }

    const buffer = await readFile(filePath)
    // Guess content type from extension
    const ext = path.extname(safeName).toLowerCase()
    const contentTypeMap: Record<string, string> = {
      '.pdf': 'application/pdf',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
      '.txt': 'text/plain',
      '.md': 'text/markdown',
      '.doc': 'application/msword',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.xls': 'application/vnd.ms-excel',
      '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      '.ppt': 'application/vnd.ms-powerpoint',
      '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      '.zip': 'application/zip',
      '.rar': 'application/vnd.rar',
    }
    const contentType = contentTypeMap[ext] || 'application/octet-stream'

    const headers = new Headers()
    headers.set('Content-Type', contentType)
    headers.set('Content-Disposition', `inline; filename="${safeName}"`)
    // Cache 1 jam (file materi tidak berubah)
    headers.set('Cache-Control', 'private, max-age=3600')

    return new NextResponse(buffer, { status: 200, headers })
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Server error' }, { status: 500 })
  }
} 