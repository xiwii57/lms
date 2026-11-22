import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { db } from '@/lib/db'
import { logAction } from '@/lib/logger'

// ============================================================================
// POST - reopen a single auto-submitted/expired session
// ----------------------------------------------------------------------------
// OPTIMIZED:
//   - 2 query total (findUnique + update) — sebelumnya sama tapi pakai include
//     yang tidak perlu
//   - Hapus import deleteCapture (fitur capture sudah dihapus)
//   - logAction di-fire background (tidak block response)
// ============================================================================
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession()
  if (!session || session.role !== 'OPERATOR') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const { id } = await params

    // 1 query: ambil session + ujian info (select minimal)
    const ujianSession = await db.ujianSession.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        startTime: true,
        ujian: {
          select: { title: true, durationMin: true },
        },
      },
    })
    if (!ujianSession) {
      return NextResponse.json({ error: 'Sesi tidak ditemukan' }, { status: 404 })
    }
    if (ujianSession.status === 'IN_PROGRESS') {
      return NextResponse.json(
        { error: 'Sesi masih berjalan, tidak perlu dibuka kembali' },
        { status: 400 },
      )
    }

    // Calculate remaining time: original endTime - now, capped at duration
    const now = new Date()
    const elapsed = now.getTime() - new Date(ujianSession.startTime).getTime()
    const durationMs = ujianSession.ujian.durationMin * 60000
    const remaining = Math.max(1, durationMs - elapsed)
    const newEndTime = new Date(now.getTime() + Math.min(remaining, durationMs))

    // 1 query: update session
    const updated = await db.ujianSession.update({
      where: { id },
      data: {
        status: 'IN_PROGRESS',
        autoSubmitted: false,
        reason: null,
        submittedAt: null,
        endTime: newEndTime,
      },
      select: { id: true, status: true, endTime: true },
    })

    // Log di background — tidak block response
    logAction(
      session.id,
      'REOPEN_SESSION',
      `Operator membuka kembali sesi ${id} (${ujianSession.ujian.title})`,
      'INFO',
    ).catch(() => {})

    return NextResponse.json({
      session: updated,
      remainingMin: Math.round(remaining / 60000),
    })
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Server error' }, { status: 500 })
  }
}