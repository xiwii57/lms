import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSession } from '@/lib/session'
import { logAction } from '@/lib/logger'

// ============================================================================
// GET - detail pertemuan (with materi + tugas list)
// ============================================================================
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getSession()
    if (!session || session.role !== 'DOSEN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await params

    // Validate ownership: dosen harus pemilik DosenAjar dari pertemuan ini
    const pertemuan = await db.pertemuan.findUnique({
      where: { id },
      select: {
        id: true,
        dosenAjarId: true,
        pertemuanKe: true,
        tanggal: true,
        topic: true,
        description: true,
        createdAt: true,
        updatedAt: true,
        dosenAjar: {
          select: {
            dosenId: true,
            mataKuliah: { select: { name: true, code: true } },
            kelas: { select: { name: true } },
          },
        },
        materi: {
          select: {
            id: true,
            title: true,
            fileName: true,
            filePath: true,
            fileSize: true,
            fileType: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        },
        tugas: {
          select: {
            id: true,
            title: true,
            description: true,
            deadline: true,
            fileName: true,
            filePath: true,
            createdAt: true,
            _count: { select: { submissions: true } },
          },
          orderBy: { deadline: 'asc' },
        },
      },
    })

    if (!pertemuan) {
      return NextResponse.json({ error: 'Pertemuan tidak ditemukan' }, { status: 404 })
    }
    if (pertemuan.dosenAjar.dosenId !== session.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Strip dosenId dari response (tidak perlu expose)
    const { dosenAjar, ...rest } = pertemuan
    return NextResponse.json({ pertemuan: { ...rest, mataKuliah: dosenAjar.mataKuliah, kelas: dosenAjar.kelas } })
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Server error' }, { status: 500 })
  }
}

// ============================================================================
// PATCH - update pertemuan
// Body: { topic?, description?, tanggal? }
// ============================================================================
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getSession()
    if (!session || session.role !== 'DOSEN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await params
    const body = await req.json()
    const { topic, description, tanggal } = body

    // Validate ownership
    const existing = await db.pertemuan.findUnique({
      where: { id },
      select: { dosenAjar: { select: { dosenId: true } } },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Pertemuan tidak ditemukan' }, { status: 404 })
    }
    if (existing.dosenAjar.dosenId !== session.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Validation
    if (topic !== undefined && topic.length > 200) {
      return NextResponse.json({ error: 'topic maksimal 200 karakter' }, { status: 400 })
    }
    if (description !== undefined && description && description.length > 2000) {
      return NextResponse.json({ error: 'description maksimal 2000 karakter' }, { status: 400 })
    }
    let tanggalDate: Date | undefined
    if (tanggal !== undefined) {
      tanggalDate = new Date(tanggal)
      if (isNaN(tanggalDate.getTime())) {
        return NextResponse.json({ error: 'tanggal tidak valid' }, { status: 400 })
      }
    }

    const updated = await db.pertemuan.update({
      where: { id },
      data: {
        ...(topic !== undefined && { topic: topic.trim() }),
        ...(description !== undefined && { description: description?.trim() || null }),
        ...(tanggalDate && { tanggal: tanggalDate }),
      },
      select: { id: true, topic: true, description: true, tanggal: true },
    })

    logAction(session.id, 'UPDATE_PERTEMUAN', `Update pertemuan ${id}`, 'INFO').catch(() => {})

    return NextResponse.json({ pertemuan: updated })
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Server error' }, { status: 500 })
  }
}

// ============================================================================
// DELETE - hapus pertemuan + semua materi + tugas terkait (cascade)
// ============================================================================
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getSession()
    if (!session || session.role !== 'DOSEN') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await params

    // Validate ownership
    const existing = await db.pertemuan.findUnique({
      where: { id },
      select: { dosenAjar: { select: { dosenId: true } } },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Pertemuan tidak ditemukan' }, { status: 404 })
    }
    if (existing.dosenAjar.dosenId !== session.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Cascade delete: materi + tugas terkait akan otomatis terhapus
    // (materi: ON DELETE CASCADE; tugas: ON DELETE SET NULL — tugas tetap ada tanpa pertemuan)
    await db.pertemuan.delete({ where: { id } })

    logAction(session.id, 'DELETE_PERTEMUAN', `Hapus pertemuan ${id}`, 'WARN').catch(() => {})

    return NextResponse.json({ success: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Server error' }, { status: 500 })
  }
}
