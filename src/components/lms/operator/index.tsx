'use client'
import { DashboardShell } from '@/components/lms/shared/shell'
import { Unlock, Users, RefreshCw, AlertCircle, Clock, Shield, Search, Loader2 } from 'lucide-react'
import { useEffect, useState, useCallback, useRef } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { PageHeader, EmptyState, StatCard } from '@/components/lms/shared/ui'
import { formatDateTime, statusBadge } from '@/components/lms/shared/format'
import { fetchWithCache, clearCached } from '@/lib/client-cache'
import { toast } from 'sonner'

interface SessionItem {
  id: string
  status: string
  autoSubmitted: boolean
  reason: string | null
  startTime: string
  endTime: string
  submittedAt: string | null
  violationCount: number
  mahasiswa: { id: string; name: string; nim: string | null; email: string }
  ujian: { id: string; title: string; type: string; durationMin: number; dosenAjar: { mataKuliah: { name: string } } }
}

const NAV_ITEMS = [
  { id: 'op-dashboard', label: 'Dashboard', icon: Shield },
]

export function OperatorApp() {
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reopenId, setReopenId] = useState<string | null>(null)
  const [reopenName, setReopenName] = useState('')
  const [bulkOpen, setBulkOpen] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)
  const [search, setSearch] = useState('')

  // Ref untuk track sessions terbaru (untuk polling conditional)
  const sessionsRef = useRef<SessionItem[]>([])
  useEffect(() => {
    sessionsRef.current = sessions
  }, [sessions])

  const load = useCallback(async (skipCache = false) => {
    if (skipCache) clearCached('op-sessions')
    try {
      setError(null)
      const params = new URLSearchParams()
      if (search.trim()) params.set('search', search.trim())
      const url = `/api/operator/sessions?${params.toString()}`

      // Pakai cache (TTL 15 detik) — operator butuh data cukup fresh tapi tidak real-time
      const { data: cached, fresh } = await fetchWithCache<{ sessions: SessionItem[] }>(
        `op-sessions-${search}`,
        url,
        undefined,
        15_000,
      )

      if (cached) {
        setSessions(cached.sessions || [])
        setLoading(false)
      }
      if (fresh) {
        setSessions(fresh.sessions || [])
        setLoading(false)
      }
    } catch (e: any) {
      setError(e.message)
      setLoading(false)
    }
  }, [search])

  useEffect(() => {
    load()
    // Polling 30 detik (sebelumnya 10 detik) — operator tidak butuh real-time
    // Hanya refresh kalau ada sesi IN_PROGRESS (sedang ujian) atau AUTO_SUBMITTED (perlu reopen)
    const interval = setInterval(() => {
      const hasActiveOrAuto = sessionsRef.current.some(
        (s) => s.status === 'IN_PROGRESS' || s.status === 'AUTO_SUBMITTED',
      )
      if (hasActiveOrAuto) {
        load(true) // skip cache supaya data fresh
      }
    }, 30_000)
    return () => clearInterval(interval)
  }, [load])

  async function handleReopen() {
    if (!reopenId) return
    setActionLoading(true)
    try {
      const res = await fetch(`/api/operator/sessions/${reopenId}/reopen`, {
        method: 'POST',
        credentials: 'include',
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Gagal')
      toast.success(`Sesi dibuka kembali (${json.remainingMin} menit tersisa)`)
      setReopenId(null)
      // Clear cache + refresh data
      clearCached(`op-sessions-${search}`)
      await load(true)
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setActionLoading(false)
    }
  }

  async function handleBulkReopen() {
    setActionLoading(true)
    try {
      const res = await fetch('/api/operator/bulk-reopen', {
        method: 'POST',
        credentials: 'include',
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Gagal')
      toast.success(`${json.reopened} sesi dibuka kembali`)
      setBulkOpen(false)
      clearCached(`op-sessions-${search}`)
      await load(true)
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setActionLoading(false)
    }
  }

  const submittedSessions = sessions.filter(
    (s) => s.status === 'SUBMITTED' || s.status === 'AUTO_SUBMITTED' || s.status === 'EXPIRED',
  )
  const activeSessions = sessions.filter((s) => s.status === 'IN_PROGRESS')
  const autoSubmittedCount = sessions.filter((s) => s.autoSubmitted).length

  return (
    <DashboardShell navItems={NAV_ITEMS} roleLabel="Operator">
      <PageHeader
        title="Dashboard Operator"
        description="Kelola sesi ujian yang auto-submit"
        action={
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => load(true)} disabled={loading}>
              <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            {submittedSessions.length > 0 && (
              <Button size="sm" onClick={() => setBulkOpen(true)}>
                <Unlock className="w-4 h-4 mr-2" />
                Buka Semua ({submittedSessions.length})
              </Button>
            )}
          </div>
        }
      />

      {/* Search */}
      <div className="relative mb-4 max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Cari nama, NIM, atau ujian..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <StatCard label="Sesi Aktif" value={activeSessions.length} icon={Clock} color="text-emerald-600" description="Sedang ujian" />
        <StatCard label="Auto-Submit" value={autoSubmittedCount} icon={AlertCircle} color="text-amber-600" description="Perlu dibuka" />
        <StatCard label="Submitted" value={submittedSessions.length} icon={Unlock} color="text-blue-600" description="Total reopen" />
        <StatCard label="Total Sesi" value={sessions.length} icon={Users} description="7 hari terakhir" />
      </div>

      {error ? (
        <Card><CardContent className="p-6"><EmptyState icon={AlertCircle} title="Gagal memuat" description={error} /></CardContent></Card>
      ) : loading && sessions.length === 0 ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{[0,1,2,3,4,5].map(i => <Skeleton key={i} className="h-44" />)}</div>
      ) : submittedSessions.length === 0 ? (
        <Card><CardContent className="p-6">
          <EmptyState icon={Unlock} title="Tidak ada sesi perlu dibuka" description="Sesi mahasiswa yang auto-submit akan muncul di sini" />
        </CardContent></Card>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {submittedSessions.map((s) => {
            const sb = statusBadge(s.status)
            return (
              <Card key={s.id} className={s.autoSubmitted ? 'border-destructive/30' : ''}>
                <CardContent className="p-4 space-y-3">
                  {/* Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-sm truncate">{s.mahasiswa.name}</div>
                      <div className="text-xs text-muted-foreground">{s.mahasiswa.nim || '-'}</div>
                    </div>
                    <Badge variant={sb.variant} className="flex-shrink-0">{sb.label}</Badge>
                  </div>

                  {/* Ujian info */}
                  <div className="text-xs text-muted-foreground space-y-0.5">
                    <div className="font-medium text-foreground truncate">{s.ujian?.title}</div>
                    <div>{s.ujian?.type} • {s.ujian?.durationMin} menit</div>
                    {s.ujian?.dosenAjar?.mataKuliah?.name && (
                      <div>{s.ujian.dosenAjar.mataKuliah.name}</div>
                    )}
                  </div>

                  {/* Violation info */}
                  {s.reason && (
                    <div className="text-xs text-destructive bg-destructive/5 rounded p-2">
                      <strong>Alasan:</strong> {s.reason}
                    </div>
                  )}
                  {s.violationCount > 0 && (
                    <div className="flex items-center gap-1 text-xs text-amber-600">
                      <AlertCircle className="w-3 h-3" />
                      {s.violationCount}x pelanggaran terdeteksi
                    </div>
                  )}

                  {/* Submit time */}
                  {s.submittedAt && (
                    <div className="text-xs text-muted-foreground">
                      Submit: {formatDateTime(s.submittedAt)}
                    </div>
                  )}

                  {/* Action */}
                  <Button size="sm" className="w-full" onClick={() => { setReopenId(s.id); setReopenName(s.mahasiswa.name) }}>
                    <Unlock className="w-3.5 h-3.5 mr-1" />
                    Buka Kembali
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Single Reopen Dialog — dengan animasi loading */}
      <AlertDialog open={!!reopenId} onOpenChange={(o) => !o && !actionLoading && setReopenId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Unlock className="w-5 h-5 text-primary" />
              Buka Kembali Sesi Ujian?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Mahasiswa <span className="font-medium text-foreground">{reopenName}</span> akan dapat melanjutkan ujian.
              {reopenId && (() => {
                const s = sessions.find(x => x.id === reopenId)
                return s?.reason ? (
                  <span className="block mt-2 p-2 rounded bg-destructive/5 text-destructive text-xs">
                    Sesi sebelumnya auto-submit karena: {s.reason}
                  </span>
                ) : ''
              })()}
              <span className="block mt-2 text-xs text-muted-foreground">
                Sisa waktu ujian akan dihitung ulang otomatis.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleReopen}
              disabled={actionLoading}
              className="min-w-[140px]"
            >
              {actionLoading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Membuka...
                </>
              ) : (
                <>
                  <Unlock className="w-4 h-4 mr-2" />
                  Ya, Buka Kembali
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Reopen Dialog — dengan animasi loading */}
      <AlertDialog open={bulkOpen} onOpenChange={(o) => !o && !actionLoading && setBulkOpen(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Unlock className="w-5 h-5 text-primary" />
              Buka Semua Sesi ({submittedSessions.length})?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Semua sesi yang sudah submit/auto-submit akan dibuka kembali sekaligus.
              Mahasiswa dapat melanjutkan ujian mereka.
              <span className="block mt-2 p-2 rounded bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs">
                ⚠ Pastikan semua mahasiswa sudah siap sebelum konfirmasi.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={actionLoading}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkReopen}
              disabled={actionLoading}
              className="min-w-[180px]"
            >
              {actionLoading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Membuka {submittedSessions.length} sesi...
                </>
              ) : (
                <>
                  <Unlock className="w-4 h-4 mr-2" />
                  Ya, Buka Semua ({submittedSessions.length})
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardShell>
  )
}