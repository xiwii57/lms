import { NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { db } from '@/lib/db'
import { logAction } from '@/lib/logger'

// ============================================================================
// POST - bulk reopen all auto-submitted/expired sessions
// ----------------------------------------------------------------------------
// OPTIMIZED:
//   - Hapus import deleteCapture (fitur capture sudah dihapus)
//   - Pakai $transaction untuk batch update (1 round trip vs N round trips)
//   - logAction di-fire background
// ============================================================================
export async function POST() {
  const session = await getSession()
  if (!session || session.role !== 'OPERATOR') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    // 1 query: ambil semua sessions yang perlu dibuka kembali
    const sessions = await db.ujianSession.findMany({
      where: { status: { in: ['SUBMITTED', 'AUTO_SUBMITTED', 'EXPIRED'] } },
      select: {
        id: true,
        startTime: true,
        ujian: { select: { title: true, durationMin: true } },
      },
    })

    if (sessions.length === 0) {
      return NextResponse.json(
        { error: 'Tidak ada sesi yang perlu dibuka kembali' },
        { status: 400 },
      )
    }

    const now = new Date()

    // 1 transaction: update semua sessions sekaligus (1 round trip ke DB)
    // vs sebelumnya N round trip (loop update)
    await db.$transaction(
      sessions.map((s) => {
        const elapsed = now.getTime() - new Date(s.startTime).getTime()
        const durationMs = s.ujian.durationMin * 60000
        const remaining = Math.max(1, durationMs - elapsed)
        const newEndTime = new Date(now.getTime() + Math.min(remaining, durationMs))

        return db.ujianSession.update({
          where: { id: s.id },
          data: {
            status: 'IN_PROGRESS',
            autoSubmitted: false,
            reason: null,
            submittedAt: null,
            endTime: newEndTime,
          },
          select: { id: true },
        })
      }),
    )

    // Log di background
    logAction(
      session.id,
      'BULK_REOPEN',
      `Operator bulk reopen ${sessions.length} sesi`,
      'WARN',
    ).catch(() => {})

    return NextResponse.json({ reopened: sessions.length, total: sessions.length })
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Server error' }, { status: 500 })
  }
}