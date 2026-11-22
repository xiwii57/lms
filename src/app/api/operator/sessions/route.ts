import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { db } from '@/lib/db'

// ============================================================================
// GET - list all exam sessions (with optional search)
// ----------------------------------------------------------------------------
// OPTIMIZED:
//   - Pakai select (bukan include) — hanya field yang dipakai di frontend
//   - Limit 200 sessions (operator tidak butuh semua history, cukup yang relevan)
//   - Hanya ambil sessions dari 7 hari terakhir (cegah load ribuan data lama)
// ============================================================================
export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'OPERATOR') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const { searchParams } = new URL(req.url)
    const search = searchParams.get('search')?.trim() || ''

    // Hanya ambil sessions dari 7 hari terakhir + limit 200
    // (operator tidak butuh semua history, hanya yang relevan untuk reopen)
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)

    const where: any = {
      status: { in: ['IN_PROGRESS', 'AUTO_SUBMITTED', 'SUBMITTED', 'EXPIRED'] },
      startTime: { gte: sevenDaysAgo },
    }
    if (search) {
      where.AND = [
        { status: { in: ['IN_PROGRESS', 'AUTO_SUBMITTED', 'SUBMITTED', 'EXPIRED'] } },
        {
          OR: [
            { mahasiswa: { name: { contains: search, mode: 'insensitive' } } },
            { mahasiswa: { nim: { contains: search, mode: 'insensitive' } } },
            { mahasiswa: { email: { contains: search, mode: 'insensitive' } } },
            { ujian: { title: { contains: search, mode: 'insensitive' } } },
            { ujian: { dosenAjar: { mataKuliah: { name: { contains: search, mode: 'insensitive' } } } } },
          ],
        },
      ]
    }

    const sessions = await db.ujianSession.findMany({
      where,
      select: {
        id: true,
        status: true,
        autoSubmitted: true,
        reason: true,
        startTime: true,
        endTime: true,
        submittedAt: true,
        violationCount: true,
        mahasiswa: {
          select: { id: true, name: true, nim: true, email: true },
        },
        ujian: {
          select: {
            id: true,
            title: true,
            type: true,
            durationMin: true,
            dosenAjar: { select: { mataKuliah: { select: { name: true } } } },
          },
        },
      },
      orderBy: { startTime: 'desc' },
      take: 200, // limit untuk hindari load semua history
    })

    return NextResponse.json({ sessions })
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Server error' }, { status: 500 })
  }
} 