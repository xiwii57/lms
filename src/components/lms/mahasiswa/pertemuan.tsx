'use client'
import { useEffect, useState, useCallback } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { PageHeader, EmptyState } from '@/components/lms/shared/ui'
import { formatDateTime, formatDate, bytesToSize, timeUntil } from '@/components/lms/shared/format'
import {
  CalendarDays, FileText, FileUp, Download, Loader2, AlertCircle, BookOpen,
  ChevronRight, Clock, CheckCircle, Upload, Award,
} from 'lucide-react'
import { toast } from 'sonner'
import { fetchWithCache, clearCached } from '@/lib/client-cache'

// ============================================================================
// TYPES
// ============================================================================
interface MateriItem {
  id: string
  title: string
  fileName: string
  filePath: string
  fileSize: number | null
  createdAt: string
}

interface TugasSubmission {
  id: string
  fileName: string
  filePath: string
  fileSize: number | null
  submittedAt: string
  nilai: number | null
  feedback: string | null
}

interface TugasItem {
  id: string
  title: string
  description: string
  deadline: string
  fileName: string | null
  filePath: string | null
  createdAt: string
  submissions: TugasSubmission[]
}

interface PertemuanItem {
  id: string
  pertemuanKe: number
  tanggal: string
  topic: string
  description: string | null
  dosenAjar: {
    id: string
    mataKuliah: { name: string; code: string }
    kelas: { name: string }
    dosen: { name: string }
  }
  materi: MateriItem[]
  tugas: TugasItem[]
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================
export function MahasiswaPertemuan() {
  const [pertemuanList, setPertemuanList] = useState<PertemuanItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Dialog detail pertemuan
  const [detailTarget, setDetailTarget] = useState<PertemuanItem | null>(null)
  const [activeTab, setActiveTab] = useState<string>('materi')

  // Submit tugas dialog
  const [submitTugasTarget, setSubmitTugasTarget] = useState<TugasItem | null>(null)
  const [submitLoading, setSubmitLoading] = useState(false)

  // ============================================================================
  // LOAD LIST PERTEMUAN (with cache)
  // ============================================================================
  const load = useCallback(async (skipCache = false) => {
    const cacheKey = 'mhs-pertemuan'
    if (skipCache) clearCached(cacheKey)
    try {
      setError(null)
      const { data: cached, fresh } = await fetchWithCache<{ pertemuan: PertemuanItem[] }>(
        cacheKey,
        '/api/mahasiswa/pertemuan',
        undefined,
        30_000, // TTL 30 detik
      )

      if (cached) {
        setPertemuanList(cached.pertemuan || [])
        setLoading(false)
      }
      if (fresh) {
        setPertemuanList(fresh.pertemuan || [])
        setLoading(false)
      }
    } catch (e: any) {
      setError(e.message)
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // ============================================================================
  // SUBMIT TUGAS
  // ============================================================================
  async function handleSubmitTugas(e: React.FormEvent<HTMLFormElement>) {
    if (!submitTugasTarget) return
    e.preventDefault()
    setSubmitLoading(true)
    const fd = new FormData(e.currentTarget)
    fd.append('tugasId', submitTugasTarget.id)
    if (!fd.get('file')) {
      toast.error('File jawaban wajib')
      setSubmitLoading(false)
      return
    }
    try {
      const res = await fetch('/api/mahasiswa/tugas/submit', {
        method: 'POST',
        body: fd,
        credentials: 'include',
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Gagal submit')
      toast.success('Tugas berhasil di-submit!')
      setSubmitTugasTarget(null)
      // Clear cache + reload
      clearCached('mhs-pertemuan')
      await load(true)
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setSubmitLoading(false)
    }
  }

  // ============================================================================
  // RENDER
  // ============================================================================
  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}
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

  if (pertemuanList.length === 0) {
    return (
      <Card><CardContent className="p-6">
        <EmptyState
          icon={CalendarDays}
          title="Belum ada pertemuan"
          description="Dosen belum membuat pertemuan untuk kelas Anda"
        />
      </CardContent></Card>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pertemuan"
        description="Materi dan tugas dari setiap pertemuan kelas Anda"
      />

      <div className="grid gap-3">
        {pertemuanList.map((p) => {
          const totalTugas = p.tugas.length
          const submittedTugas = p.tugas.filter((t) => t.submissions.length > 0).length
          const overdueTugas = p.tugas.filter(
            (t) => t.submissions.length === 0 && new Date(t.deadline) < new Date(),
          ).length

          return (
            <Card key={p.id} className="hover:border-primary/50 transition-colors">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  {/* Left: Info */}
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-12 h-12 rounded-lg bg-primary/10 text-primary flex items-center justify-center flex-shrink-0 font-bold">
                      {p.pertemuanKe}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-sm sm:text-base truncate">{p.topic}</div>
                      <div className="text-xs text-muted-foreground mt-0.5 truncate">
                        {p.dosenAjar?.mataKuliah?.name} · {p.dosenAjar?.kelas?.name}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                        <CalendarDays className="w-3 h-3" />
                        {formatDate(p.tanggal)}
                      </div>
                    </div>
                  </div>

                  {/* Right: Badges + Action */}
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Badge variant="outline" className="text-xs">
                      <FileText className="w-3 h-3 mr-1" />
                      {p.materi.length}
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      <BookOpen className="w-3 h-3 mr-1" />
                      {totalTugas}
                    </Badge>
                    {overdueTugas > 0 && (
                      <Badge variant="destructive" className="text-xs">
                        {overdueTugas} lewat
                      </Badge>
                    )}
                    {submittedTugas === totalTugas && totalTugas > 0 && (
                      <Badge variant="default" className="text-xs bg-emerald-600 hover:bg-emerald-600">
                        <CheckCircle className="w-3 h-3 mr-1" />
                        Selesai
                      </Badge>
                    )}
                    <Button size="sm" onClick={() => { setDetailTarget(p); setActiveTab('materi') }}>
                      Lihat
                      <ChevronRight className="w-3.5 h-3.5 ml-1" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* === DIALOG DETAIL PERTEMUAN === */}
      <Dialog open={!!detailTarget} onOpenChange={(o) => !o && setDetailTarget(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 flex-wrap">
              {detailTarget && (
                <>
                  <Badge variant="secondary">Pertemuan ke-{detailTarget.pertemuanKe}</Badge>
                  <span className="text-base">{detailTarget.topic}</span>
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {detailTarget && `${detailTarget.dosenAjar?.mataKuliah?.name} · ${detailTarget.dosenAjar?.kelas?.name} · ${formatDate(detailTarget.tanggal)}`}
            </DialogDescription>
          </DialogHeader>

          {detailTarget && (
            <>
              {/* Description */}
              {detailTarget.description && (
                <div className="p-3 rounded-md bg-muted/30 text-sm text-muted-foreground">
                  {detailTarget.description}
                </div>
              )}

              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="materi">
                    <FileText className="w-4 h-4 mr-1.5" />
                    Materi ({detailTarget.materi.length})
                  </TabsTrigger>
                  <TabsTrigger value="tugas">
                    <BookOpen className="w-4 h-4 mr-1.5" />
                    Tugas ({detailTarget.tugas.length})
                  </TabsTrigger>
                </TabsList>

                {/* === TAB MATERI === */}
                <TabsContent value="materi" className="space-y-2 mt-4">
                  {detailTarget.materi.length === 0 ? (
                    <div className="text-center py-6 text-sm text-muted-foreground border border-dashed rounded-lg">
                      <FileText className="w-8 h-8 mx-auto mb-2 opacity-50" />
                      Belum ada materi di pertemuan ini
                    </div>
                  ) : (
                    detailTarget.materi.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 p-3 rounded-md bg-card border"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium truncate">{m.title}</div>
                          <div className="text-xs text-muted-foreground truncate mt-0.5">
                            {m.fileName} · {bytesToSize(m.fileSize)}
                          </div>
                        </div>
                        <a
                          href={m.filePath.startsWith('/api') ? m.filePath : `/api${m.filePath}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center w-9 h-9 rounded-md hover:bg-accent flex-shrink-0"
                          title="Download materi"
                        >
                          <Download className="w-4 h-4" />
                        </a>
                      </div>
                    ))
                  )}
                </TabsContent>

                {/* === TAB TUGAS === */}
                <TabsContent value="tugas" className="space-y-2 mt-4">
                  {detailTarget.tugas.length === 0 ? (
                    <div className="text-center py-6 text-sm text-muted-foreground border border-dashed rounded-lg">
                      <BookOpen className="w-8 h-8 mx-auto mb-2 opacity-50" />
                      Belum ada tugas di pertemuan ini
                    </div>
                  ) : (
                    detailTarget.tugas.map((t) => {
                      const submission = t.submissions[0]
                      const isSubmitted = !!submission
                      const isOverdue = !isSubmitted && new Date(t.deadline) < new Date()
                      const isGraded = submission?.nilai != null

                      return (
                        <div key={t.id} className="p-3 rounded-md bg-card border space-y-2">
                          {/* Header */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-medium truncate">{t.title}</div>
                              <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1 flex-wrap">
                                <Clock className="w-3 h-3" />
                                Deadline: {formatDateTime(t.deadline)}
                                {!isSubmitted && (
                                  <span className={isOverdue ? 'text-destructive font-medium' : 'text-amber-600'}>
                                    {' '}({isOverdue ? 'lewat' : timeUntil(t.deadline)})
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 flex-shrink-0">
                              {isSubmitted ? (
                                <Badge variant={isGraded ? 'default' : 'secondary'} className={
                                  isGraded ? 'bg-emerald-600 hover:bg-emerald-600' : ''
                                }>
                                  <CheckCircle className="w-3 h-3 mr-1" />
                                  {isGraded ? `Nilai: ${submission.nilai}` : 'Submitted'}
                                </Badge>
                              ) : isOverdue ? (
                                <Badge variant="destructive">Lewat</Badge>
                              ) : (
                                <Button
                                  size="sm"
                                  onClick={() => setSubmitTugasTarget(t)}
                                >
                                  <Upload className="w-3.5 h-3.5 mr-1" />
                                  Submit
                                </Button>
                              )}
                            </div>
                          </div>

                          {/* Description */}
                          <div className="text-xs text-muted-foreground line-clamp-3">
                            {t.description}
                          </div>

                          {/* File tugas dari dosen (opsional) */}
                          {t.filePath && (
                            <a
                              href={t.filePath.startsWith('/api') ? t.filePath : `/api${t.filePath}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                            >
                              <Download className="w-3 h-3" />
                              Download file tugas dari dosen
                            </a>
                          )}

                          {/* Submission info */}
                          {submission && (
                            <div className="pt-2 border-t space-y-1">
                              <div className="flex items-center gap-2 text-xs">
                                <CheckCircle className="w-3 h-3 text-emerald-600" />
                                <span className="text-muted-foreground">Submitted: {formatDateTime(submission.submittedAt)}</span>
                                <a
                                  href={submission.filePath.startsWith('/api') ? submission.filePath : `/api${submission.filePath}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="ml-auto inline-flex items-center gap-1 text-primary hover:underline"
                                >
                                  <Download className="w-3 h-3" />
                                  File Anda
                                </a>
                              </div>
                              {submission.feedback && (
                                <div className="text-xs p-2 rounded bg-muted/30">
                                  <strong className="flex items-center gap-1">
                                    <Award className="w-3 h-3" />
                                    Feedback dosen:
                                  </strong>
                                  <p className="mt-1 text-muted-foreground">{submission.feedback}</p>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })
                  )}
                </TabsContent>
              </Tabs>
            </>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailTarget(null)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* === DIALOG SUBMIT TUGAS === */}
      <Dialog open={!!submitTugasTarget} onOpenChange={(o) => !o && !submitLoading && setSubmitTugasTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Upload className="w-5 h-5 text-primary" />
              Submit Tugas
            </DialogTitle>
            <DialogDescription>
              {submitTugasTarget && `${submitTugasTarget.title} · Deadline: ${formatDateTime(submitTugasTarget.deadline)}`}
            </DialogDescription>
          </DialogHeader>
          {submitTugasTarget && (
            <form onSubmit={handleSubmitTugas} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="submit-file">File Jawaban</Label>
                <div className="border-2 border-dashed border-border rounded-md p-4 text-center hover:border-primary transition-colors cursor-pointer">
                  <input
                    id="submit-file"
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
                  <label htmlFor="submit-file" className="cursor-pointer flex flex-col items-center gap-2">
                    <FileUp className="w-8 h-8 text-muted-foreground" />
                    <div>
                      <div className="font-medium text-sm">Klik untuk pilih file</div>
                      <div className="text-xs text-muted-foreground mt-1">PDF, DOCX, PPTX, JPG, PNG, ZIP (max 50MB)</div>
                    </div>
                  </label>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="submit-note">Catatan (opsional)</Label>
                <Textarea
                  id="submit-note"
                  name="note"
                  maxLength={500}
                  rows={3}
                  placeholder="Catatan untuk dosen..."
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setSubmitTugasTarget(null)} disabled={submitLoading}>
                  Batal
                </Button>
                <Button type="submit" disabled={submitLoading} className="min-w-[120px]">
                  {submitLoading ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Submit...</>
                  ) : (
                    <><Upload className="w-4 h-4 mr-2" /> Submit Tugas</>
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}