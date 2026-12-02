import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/session'
import { logAction } from '@/lib/logger'
import { unlink } from 'fs/promises'
import path from 'path'

const UPLOAD_DIR = process.env.NODE_ENV === 'production' ? '/tmp/uploads/materi' : path.join(process.cwd(), 'uploads', 'materi')

// ============================================================================
// DELETE - hapus materi file dari pertemuan
// ----------------------------------------------------------------------------
// Security:
//   - Validate ownership: dosen → pertemuan → dosenAjar → dosenId
//   - Hapus file dari filesystem + record dari database
// ============================================================================
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; materiId: string }> },
) {
  try {
    const session = await getSession()
    if (!session || session.role !== 'DOSEN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id, materiId } = await params

    // Validate ownership: materi must belong to pertemuan owned by this dosen
    const materi = await db.materiPertemuan.findUnique({
      where: { id: materiId },
      select: {
        id: true,
        fileName: true,
        filePath: true,
        pertemuan: {
          select: {
            id: true,
            dosenAjar: { select: { dosenId: true } },
          },
        },
      },
    })

    if (!materi) {
      return NextResponse.json({ error: 'Materi tidak ditemukan' }, { status: 404 })
    }
    // Cek materi.pertemuan.id match dengan id dari URL (cegah IDOR via URL manipulation)
    if (materi.pertemuan.id !== id) {
      return NextResponse.json({ error: 'Materi tidak terkait pertemuan ini' }, { status: 400 })
    }
    if (materi.pertemuan.dosenAjar.dosenId !== session.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Hapus file dari filesystem (best effort — kalau gagal, tetap hapus record)
    if (materi.filePath) {
      const fileName = materi.filePath.split('/').pop()
      if (fileName) {
        try {
          await unlink(path.join(UPLOAD_DIR, fileName))
        } catch {
          // File tidak ada atau sudah dihapus — ignore, tetap hapus record DB
        }
      }
    }

    // Hapus record dari database
    await db.materiPertemuan.delete({ where: { id: materiId } })

    logAction(
      session.id,
      'DELETE_MATERI',
      `Hapus materi "${materi.fileName}" dari pertemuan ${id}`,
      'WARN',
    ).catch(() => {})

    return NextResponse.json({ success: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Server error' }, { status: 500 })
  }
} 