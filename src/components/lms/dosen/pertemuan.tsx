'use client'
import { useEffect, useState, useCallback, useRef } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from '@/components/ui/accordion'
import { PageHeader, EmptyState } from '@/components/lms/shared/ui'
import { formatDateTime, formatDate, bytesToSize } from '@/components/lms/shared/format'
import {
  CalendarDays, Plus, Trash2, Upload, FileText, FileUp, Download, Loader2, ChevronRight,
  AlertCircle, BookOpen, Pencil,
} from 'lucide-react'
import { toast } from 'sonner'
import { fetchWithCache, clearCached } from '@/lib/client-cache'

// ============================================================================
// TYPES
// ============================================================================
interface DosenAjarInfo {
  id: string
  mataKuliah: { name: string; code: string }
  kelas: { name: string }
}

interface PertemuanItem {
  id: string
  dosenAjarId: string
  pertemuanKe: number
  tanggal: string
  topic: string
  description: string | null
  createdAt: string
  updatedAt: string
  dosenAjar: { mataKuliah: { name: string; code: string }; kelas: { name: string } }
  _count: { materi: number; tugas: number }
}

interface MateriItem {
  id: string
  title: string
  fileName: string
  filePath: string
  fileSize: number | null
  fileType: string | null
  createdAt: string
}

interface TugasItem {
  id: string
  title: string
  description: string
  deadline: string
  fileName: string | null
  filePath: string | null
  createdAt: string
  _count: { submissions: number }
}

interface PertemuanDetail extends PertemuanItem {
  materi: MateriItem[]
  tugas: TugasItem[]
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================
export function DosenPertemuan() {
  const [pertemuanList, setPertemuanList] = useState<PertemuanItem[]>([])
  const [dosenAjarList, setDosenAjarList] = useState<DosenAjarInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filterDosenAjar, setFilterDosenAjar] = useState<string>('all')

  // Dialog create pertemuan
  const [createOpen, setCreateOpen] = useState(false)
  const [createLoading, setCreateLoading] = useState(false)

  // Accordion expanded pertemuan (untuk load detail)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())
  const [details, setDetails] = useState<Record<string, PertemuanDetail>>({})
  const [detailLoading, setDetailLoading] = useState<Set<string>>(new Set())

  // Edit pertemuan
  const [editTarget, setEditTarget] = useState<PertemuanItem | null>(null)
  const [editLoading, setEditLoading] = useState(false)

  // Delete pertemuan
  const [deleteTarget, setDeleteTarget] = useState<PertemuanItem | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  // Materi upload
  const [materiUploadFor, setMateriUploadFor] = useState<PertemuanItem | null>(null)
  const [materiLoading, setMateriLoading] = useState(false)

  // Materi delete
  const [materiDeleteTarget, setMateriDeleteTarget] = useState<{ pertemuanId: string; materi: MateriItem } | null>(null)
  const [materiDeleteLoading, setMateriDeleteLoading] = useState(false)

  // Tugas create
  const [tugasCreateFor, setTugasCreateFor] = useState<PertemuanItem | null>(null)
  const [tugasLoading, setTugasLoading] = useState(false)

  // Refs
  const pertemuanListRef = useRef<PertemuanItem[]>([])
  useEffect(() => {
    pertemuanListRef.current = pertemuanList
  }, [pertemuanList])

  // ============================================================================
  // LOAD LIST PERTEMUAN (with cache)
  // ============================================================================
  const loadList = useCallback(async (skipCache = false) => {
    const cacheKey = `dosen-pertemuan-${filterDosenAjar}`
    if (skipCache) clearCached(cacheKey)
    try {
      setError(null)
      const url = filterDosenAjar === 'all'
        ? '/api/dosen/pertemuan'
        : `/api/dosen/pertemuan?dosenAjarId=${filterDosenAjar}`

      const { data: cached, fresh } = await fetchWithCache<{ pertemuan: PertemuanItem[]; dosenAjarList: DosenAjarInfo[] }>(
        cacheKey,
        url,
        undefined,
        30_000, // TTL 30 detik
      )

      if (cached) {
        setPertemuanList(cached.pertemuan || [])
        setDosenAjarList(cached.dosenAjarList || [])
        setLoading(false)
      }
      if (fresh) {
        setPertemuanList(fresh.pertemuan || [])
        setDosenAjarList(fresh.dosenAjarList || [])
        setLoading(false)
      }
    } catch (e: any) {
      setError(e.message)
      setLoading(false)
    }
  }, [filterDosenAjar])

  useEffect(() => {
    loadList()
  }, [loadList])

  // ============================================================================
  // LOAD DETAIL PERTEMUAN (saat accordion di-expand)
  // ============================================================================
  const loadDetail = useCallback(async (pertemuanId: string) => {
    if (details[pertemuanId]) return // sudah ada di cache state

    setDetailLoading((prev) => new Set(prev).add(pertemuanId))
    try {
      const res = await fetch(`/api/dosen/pertemuan/${pertemuanId}`, { credentials: 'include' })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Gagal')
      setDetails((prev) => ({ ...prev, [pertemuanId]: d.pertemuan }))
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setDetailLoading((prev) => {
        const next = new Set(prev)
        next.delete(pertemuanId)
        return next
      })
    }
  }, [details])

  const handleAccordionChange = (value: string) => {
    const newSet = new Set(expandedIds)
    if (value) {
      newSet.add(value)
      loadDetail(value)
    }
    setExpandedIds(newSet)
  }

  // ============================================================================
  // CREATE PERTEMUAN
  // ============================================================================
  async function handleCreatePertemuan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setCreateLoading(true)
    const fd = new FormData(e.currentTarget)
    const body = {
      dosenAjarId: fd.get('dosenAjarId') as string,
      pertemuanKe: parseInt(fd.get('pertemuanKe') as string, 10),
      tanggal: fd.get('tanggal') as string,
      topic: fd.get('topic') as string,
      description: (fd.get('description') as string) || undefined,
    }
    if (!body.dosenAjarId || !body.pertemuanKe || !body.tanggal || !body.topic) {
      toast.error('Semua field wajib diisi')
      setCreateLoading(false)
      return
    }
    try {
      const res = await fetch('/api/dosen/pertemuan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Gagal')
      toast.success(`Pertemuan ke-${body.pertemuanKe} berhasil dibuat`)
      setCreateOpen(false)
      clearCached(`dosen-pertemuan-${filterDosenAjar}`)
      await loadList(true)
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setCreateLoading(false)
    }
  }

  // ============================================================================
  // EDIT PERTEMUAN
  // ============================================================================
  async function handleEditPertemuan(e: React.FormEvent<HTMLFormElement>) {
    if (!editTarget) return
    e.preventDefault()
    setEditLoading(true)
    const fd = new FormData(e.currentTarget)
    const body = {
      topic: fd.get('topic') as string,
      description: (fd.get('description') as string) || '',
      tanggal: fd.get('tanggal') as string,
    }
    try {
      const res = await fetch(`/api/dosen/pertemuan/${editTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Gagal')
      toast.success('Pertemuan diupdate')
      setEditTarget(null)
      // Clear cache + refresh list + detail
      clearCached(`dosen-pertemuan-${filterDosenAjar}`)
      setDetails((prev) => {
        const next = { ...prev }
        delete next[editTarget.id]
        return next
      })
      await loadList(true)
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setEditLoading(false)
    }
  }

  // ============================================================================
  // DELETE PERTEMUAN
  // ============================================================================
  async function handleDeletePertemuan() {
    if (!deleteTarget) return
    setDeleteLoading(true)
    try {
      const res = await fetch(`/api/dosen/pertemuan/${deleteTarget.id}`, {
        method: 'DELETE',
        credentials: 'include',
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Gagal')
      toast.success('Pertemuan dihapus')
      setDeleteTarget(null)
      clearCached(`dosen-pertemuan-${filterDosenAjar}`)
      setDetails((prev) => {
        const next = { ...prev }
        delete next[deleteTarget.id]
        return next
      })
      await loadList(true)
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setDeleteLoading(false)
    }
  }

  // ============================================================================
  // UPLOAD MATERI
  // ============================================================================
  async function handleUploadMateri(e: React.FormEvent<HTMLFormElement>) {
    if (!materiUploadFor) return
    e.preventDefault()
    setMateriLoading(true)
    const fd = new FormData(e.currentTarget)
    if (!fd.get('file')) {
      toast.error('File wajib')
      setMateriLoading(false)
      return
    }
    try {
      const res = await fetch(`/api/dosen/pertemuan/${materiUploadFor.id}/materi`, {
        method: 'POST',
        body: fd,
        credentials: 'include',
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Gagal')
      toast.success('Materi berhasil diupload')
      setMateriUploadFor(null)
      // Refresh detail pertemuan
      setDetails((prev) => {
        const next = { ...prev }
        delete next[materiUploadFor.id]
        return next
      })
      loadDetail(materiUploadFor.id)
      // Refresh list untuk update _count
      clearCached(`dosen-pertemuan-${filterDosenAjar}`)
      await loadList(true)
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setMateriLoading(false)
    }
  }

  // ============================================================================
  // DELETE MATERI
  // ============================================================================
  async function handleDeleteMateri() {
    if (!materiDeleteTarget) return
    setMateriDeleteLoading(true)
    try {
      const res = await fetch(
        `/api/dosen/pertemuan/${materiDeleteTarget.pertemuanId}/materi/${materiDeleteTarget.materi.id}`,
        { method: 'DELETE', credentials: 'include' },
      )
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Gagal')
      toast.success('Materi dihapus')
      const pertemuanId = materiDeleteTarget.pertemuanId
      setMateriDeleteTarget(null)
      setDetails((prev) => {
        const next = { ...prev }
        delete next[pertemuanId]
        return next
      })
      loadDetail(pertemuanId)
      clearCached(`dosen-pertemuan-${filterDosenAjar}`)
      await loadList(true)
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setMateriDeleteLoading(false)
    }
  }

  // ============================================================================
  // CREATE TUGAS (inline di pertemuan)
  // ============================================================================
  async function handleCreateTugas(e: React.FormEvent<HTMLFormElement>) {
    if (!tugasCreateFor) return
    e.preventDefault()
    setTugasLoading(true)
    const fd = new FormData(e.currentTarget)
    fd.append('dosenAjarId', tugasCreateFor.dosenAjarId)
    fd.append('pertemuanId', tugasCreateFor.id)
    try {
      const res = await fetch('/api/dosen/tugas', {
        method: 'POST',
        body: fd,
        credentials: 'include',
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Gagal')
      toast.success('Tugas berhasil dibuat')
      setTugasCreateFor(null)
      const pertemuanId = tugasCreateFor.id
      setDetails((prev) => {
        const next = { ...prev }
        delete next[pertemuanId]
        return next
      })
      loadDetail(pertemuanId)
      clearCached(`dosen-pertemuan-${filterDosenAjar}`)
      await loadList(true)
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setTugasLoading(false)
    }
  }

  // ============================================================================
  // RENDER
  // ============================================================================
  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-10 w-full" />
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}
      </div>
    )
  }

  if (error) {
    return (
      <Card><CardContent className="p-6">
        <EmptyState icon={AlertCircle} title="Gagal memuat" description={error} />
      </CardContent></Card>
    )
  }

  // Filter list (sudah difilter di API, tapi untuk safety)
  const filteredList = filterDosenAjar === 'all'
    ? pertemuanList
    : pertemuanList.filter((p) => p.dosenAjarId === filterDosenAjar)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pertemuan"
        description="Kelola pertemuan, materi, dan tugas per pertemuan"
        action={
          <Button onClick={() => setCreateOpen(true)} disabled={dosenAjarList.length === 0}>
            <Plus className="w-4 h-4 mr-2" />
            Tambah Pertemuan
          </Button>
        }
      />

      {/* Filter by kelas */}
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Filter kelas:</span>
        <Select value={filterDosenAjar} onValueChange={setFilterDosenAjar}>
          <SelectTrigger className="w-64">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Kelas</SelectItem>
            {dosenAjarList.map((da) => (
              <SelectItem key={da.id} value={da.id}>
                {da.mataKuliah.name} - {da.kelas.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {dosenAjarList.length === 0 ? (
        <Card><CardContent className="p-6">
          <EmptyState
            icon={BookOpen}
            title="Belum ada kelas mengajar"
            description="Hubungi admin untuk tambahkan Anda ke kelas mengajar terlebih dahulu"
          />
        </CardContent></Card>
      ) : filteredList.length === 0 ? (
        <Card><CardContent className="p-6">
          <EmptyState
            icon={CalendarDays}
            title="Belum ada pertemuan"
            description="Klik 'Tambah Pertemuan' untuk membuat pertemuan pertama"
          />
        </CardContent></Card>
      ) : (
        <Accordion type="single" collapsible onValueChange={handleAccordionChange} className="space-y-2">
          {filteredList.map((p) => {
            const detail = details[p.id]
            const isDetailLoading = detailLoading.has(p.id)
            return (
              <AccordionItem key={p.id} value={p.id} className="border rounded-lg px-4">
                <AccordionTrigger className="hover:no-underline">
                  <div className="flex items-center gap-3 flex-1 min-w-0 text-left">
                    <Badge variant="secondary" className="flex-shrink-0">
                      Ke-{p.pertemuanKe}
                    </Badge>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-sm truncate">{p.topic}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {p.dosenAjar?.mataKuliah?.name} · {p.dosenAjar?.kelas?.name} · {formatDate(p.tanggal)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <Badge variant="outline" className="text-xs">
                        <FileText className="w-3 h-3 mr-1" />
                        {p._count?.materi || 0} materi
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        <BookOpen className="w-3 h-3 mr-1" />
                        {p._count?.tugas || 0} tugas
                      </Badge>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="pt-4 space-y-4">
                  {isDetailLoading ? (
                    <div className="flex items-center justify-center py-6">
                      <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                    </div>
                  ) : detail ? (
                    <>
                      {/* Description */}
                      {detail.description && (
                        <div className="p-3 rounded-md bg-muted/30 text-sm text-muted-foreground">
                          {detail.description}
                        </div>
                      )}

                      {/* Materi section */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-semibold flex items-center gap-1.5">
                            <FileText className="w-4 h-4 text-primary" />
                            Materi ({detail.materi.length})
                          </h4>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setMateriUploadFor(p)}
                          >
                            <Upload className="w-3.5 h-3.5 mr-1" />
                            Upload Materi
                          </Button>
                        </div>
                        {detail.materi.length === 0 ? (
                          <div className="text-xs text-muted-foreground py-2 px-3 rounded border border-dashed">
                            Belum ada materi diupload
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            {detail.materi.map((m) => (
                              <div
                                key={m.id}
                                className="flex items-center justify-between gap-2 p-2 rounded-md bg-card border"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-medium truncate">{m.title}</div>
                                  <div className="text-xs text-muted-foreground">
                                    {m.fileName} · {bytesToSize(m.fileSize)}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 flex-shrink-0">
                                  <a
                                    href={m.filePath.startsWith('/api') ? m.filePath : `/api${m.filePath}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center justify-center w-8 h-8 rounded hover:bg-accent"
                                    title="Download"
                                  >
                                    <Download className="w-4 h-4" />
                                  </a>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-8 w-8 p-0 text-destructive"
                                    onClick={() => setMateriDeleteTarget({ pertemuanId: p.id, materi: m })}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Tugas section */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-semibold flex items-center gap-1.5">
                            <BookOpen className="w-4 h-4 text-primary" />
                            Tugas ({detail.tugas.length})
                          </h4>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setTugasCreateFor(p)}
                          >
                            <Plus className="w-3.5 h-3.5 mr-1" />
                            Tambah Tugas
                          </Button>
                        </div>
                        {detail.tugas.length === 0 ? (
                          <div className="text-xs text-muted-foreground py-2 px-3 rounded border border-dashed">
                            Belum ada tugas di pertemuan ini
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            {detail.tugas.map((t) => (
                              <div
                                key={t.id}
                                className="flex items-center justify-between gap-2 p-2 rounded-md bg-card border"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="text-sm font-medium truncate">{t.title}</div>
                                  <div className="text-xs text-muted-foreground">
                                    Deadline: {formatDateTime(t.deadline)} · {t._count?.submissions || 0} submission
                                  </div>
                                </div>
                                {t.filePath && (
                                  <a
                                    href={t.filePath.startsWith('/api') ? t.filePath : `/api${t.filePath}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center justify-center w-8 h-8 rounded hover:bg-accent"
                                    title="Download file tugas"
                                  >
                                    <Download className="w-4 h-4" />
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Action pertemuan */}
                      <div className="flex justify-end gap-2 pt-2 border-t">
                        <Button size="sm" variant="ghost" onClick={() => setEditTarget(p)}>
                          <Pencil className="w-3.5 h-3.5 mr-1" />
                          Edit
                        </Button>
                        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setDeleteTarget(p)}>
                          <Trash2 className="w-3.5 h-3.5 mr-1" />
                          Hapus
                        </Button>
                      </div>
                    </>
                  ) : null}
                </AccordionContent>
              </AccordionItem>
            )
          })}
        </Accordion>
      )}

      {/* === DIALOG CREATE PERTEMUAN === */}
      <Dialog open={createOpen} onOpenChange={(o) => !o && !createLoading && setCreateOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Pertemuan Baru</DialogTitle>
            <DialogDescription>Buat pertemuan untuk kelas yang Anda ajar</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreatePertemuan} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="dosenAjarId">Kelas Mengajar</Label>
              <Select name="dosenAjarId" required>
                <SelectTrigger><SelectValue placeholder="Pilih kelas" /></SelectTrigger>
                <SelectContent>
                  {dosenAjarList.map((da) => (
                    <SelectItem key={da.id} value={da.id}>
                      {da.mataKuliah.name} - {da.kelas.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="pertemuanKe">Pertemuan Ke-</Label>
                <Input name="pertemuanKe" type="number" min={1} max={100} required placeholder="1" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tanggal">Tanggal</Label>
                <Input name="tanggal" type="datetime-local" required />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="topic">Topik Pertemuan</Label>
              <Input name="topic" maxLength={200} required placeholder="mis: Pengenalan Keamanan Jaringan" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Deskripsi (opsional)</Label>
              <Textarea name="description" maxLength={2000} rows={3} placeholder="Rangkuman materi pertemuan..." />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} disabled={createLoading}>Batal</Button>
              <Button type="submit" disabled={createLoading} className="min-w-[120px]">
                {createLoading ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Membuat...</>
                ) : (
                  <><Plus className="w-4 h-4 mr-2" /> Buat Pertemuan</>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* === DIALOG EDIT PERTEMUAN === */}
      <Dialog open={!!editTarget} onOpenChange={(o) => !o && !editLoading && setEditTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Pertemuan</DialogTitle>
            <DialogDescription>
              {editTarget && `Pertemuan ke-${editTarget.pertemuanKe} - ${editTarget.topic}`}
            </DialogDescription>
          </DialogHeader>
          {editTarget && (
            <form onSubmit={handleEditPertemuan} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="topic">Topik Pertemuan</Label>
                <Input name="topic" defaultValue={editTarget.topic} maxLength={200} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tanggal">Tanggal</Label>
                <Input
                  name="tanggal"
                  type="datetime-local"
                  required
                  defaultValue={new Date(editTarget.tanggal).toISOString().slice(0, 16)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Deskripsi (opsional)</Label>
                <Textarea name="description" defaultValue={editTarget.description || ''} maxLength={2000} rows={3} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditTarget(null)} disabled={editLoading}>Batal</Button>
                <Button type="submit" disabled={editLoading} className="min-w-[120px]">
                  {editLoading ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Menyimpan...</>
                  ) : (
                    <>Simpan Perubahan</>
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* === DIALOG DELETE PERTEMUAN === */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && !deleteLoading && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-destructive" />
              Hapus Pertemuan?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Pertemuan <strong>{deleteTarget?.topic}</strong> akan dihapus beserta semua materi.
              Tugas yang terkait akan tetap ada (status: tanpa pertemuan).
              <span className="block mt-2 p-2 rounded bg-destructive/5 text-destructive text-xs">
                ⚠ Aksi ini tidak bisa dibatalkan.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteLoading}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeletePertemuan}
              disabled={deleteLoading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 min-w-[120px]"
            >
              {deleteLoading ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Menghapus...</>
              ) : (
                <>Ya, Hapus</>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* === DIALOG UPLOAD MATERI === */}
      <Dialog open={!!materiUploadFor} onOpenChange={(o) => !o && !materiLoading && setMateriUploadFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upload Materi</DialogTitle>
            <DialogDescription>
              {materiUploadFor && `Pertemuan ke-${materiUploadFor.pertemuanKe} - ${materiUploadFor.topic}`}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUploadMateri} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">Judul Materi</Label>
              <Input name="title" maxLength={200} required placeholder="mis: Slide Pertemuan 1" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="file">File Materi</Label>
              <div className="border-2 border-dashed border-border rounded-md p-4 text-center hover:border-primary transition-colors cursor-pointer">
                <input
                  id="materi-file"
                  name="file"
                  type="file"
                  className="hidden"
                  required
                  accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.txt,.md"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) {
                      if (f.size > 50 * 1024 * 1024) {
                        toast.error('File terlalu besar (max 50MB)')
                        e.target.value = ''
                        return
                      }
                      toast.success(`File dipilih: ${f.name}`)
                    }
                  }}
                />
                <label htmlFor="materi-file" className="cursor-pointer flex flex-col items-center gap-2">
                  <FileUp className="w-8 h-8 text-muted-foreground" />
                  <div>
                    <div className="font-medium text-sm">Klik untuk pilih file</div>
                    <div className="text-xs text-muted-foreground mt-1">PDF, DOCX, PPTX, JPG, PNG, ZIP (max 50MB)</div>
                  </div>
                </label>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMateriUploadFor(null)} disabled={materiLoading}>Batal</Button>
              <Button type="submit" disabled={materiLoading} className="min-w-[120px]">
                {materiLoading ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Upload...</>
                ) : (
                  <><Upload className="w-4 h-4 mr-2" /> Upload</>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* === DIALOG DELETE MATERI === */}
      <AlertDialog
        open={!!materiDeleteTarget}
        onOpenChange={(o) => !o && !materiDeleteLoading && setMateriDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-destructive" />
              Hapus Materi?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Materi <strong>{materiDeleteTarget?.materi.title}</strong> akan dihapus permanen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={materiDeleteLoading}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteMateri}
              disabled={materiDeleteLoading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 min-w-[120px]"
            >
              {materiDeleteLoading ? (
                <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Menghapus...</>
              ) : (
                <>Ya, Hapus</>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* === DIALOG CREATE TUGAS === */}
      <Dialog open={!!tugasCreateFor} onOpenChange={(o) => !o && !tugasLoading && setTugasCreateFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Tugas untuk Pertemuan</DialogTitle>
            <DialogDescription>
              {tugasCreateFor && `Pertemuan ke-${tugasCreateFor.pertemuanKe} - ${tugasCreateFor.topic}`}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTugas} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">Judul Tugas</Label>
              <Input name="title" maxLength={200} required placeholder="mis: Tugas Individu Pertemuan 1" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Deskripsi Tugas</Label>
              <Textarea name="description" maxLength={2000} rows={4} required placeholder="Instruksi tugas..." />
            </div>
            <div className="space-y-2">
              <Label htmlFor="deadline">Deadline</Label>
              <Input name="deadline" type="datetime-local" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="file">File Tugas (opsional)</Label>
              <div className="border-2 border-dashed border-border rounded-md p-4 text-center hover:border-primary transition-colors cursor-pointer">
                <input
                  id="tugas-file"
                  name="file"
                  type="file"
                  className="hidden"
                  accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.txt,.md"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f && f.size > 50 * 1024 * 1024) {
                      toast.error('File terlalu besar (max 50MB)')
                      e.target.value = ''
                    }
                  }}
                />
                <label htmlFor="tugas-file" className="cursor-pointer flex flex-col items-center gap-2">
                  <FileUp className="w-8 h-8 text-muted-foreground" />
                  <div>
                    <div className="font-medium text-sm">Klik untuk pilih file (opsional)</div>
                    <div className="text-xs text-muted-foreground mt-1">PDF, DOCX, PPTX, JPG, PNG, ZIP (max 50MB)</div>
                  </div>
                </label>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTugasCreateFor(null)} disabled={tugasLoading}>Batal</Button>
              <Button type="submit" disabled={tugasLoading} className="min-w-[120px]">
                {tugasLoading ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Membuat...</>
                ) : (
                  <><Plus className="w-4 h-4 mr-2" /> Buat Tugas</>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
