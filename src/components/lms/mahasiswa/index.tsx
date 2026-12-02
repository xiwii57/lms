'use client'
import { useEffect } from 'react'
import { DashboardShell } from '@/components/lms/shared/shell'
import { useUIStore } from '@/lib/store'
import { LayoutDashboard, FileText, FileCheck, CalendarDays, ClipboardCheck } from 'lucide-react'
import { MahasiswaDashboard } from './dashboard'
import { MahasiswaPertemuan } from './pertemuan'
import { MahasiswaUjian } from './ujian'
import { MahasiswaJadwal } from './jadwal'
import { MahasiswaAbsensi } from './absensi'

// Tugas sekarang jadi sub-feature dari Pertemuan (akses via dialog di halaman Pertemuan)
const NAV_ITEMS = [
  { id: 'mhs-dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'mhs-pertemuan', label: 'Pertemuan', icon: FileText },
  { id: 'mhs-ujian', label: 'Ujian', icon: FileCheck },
  { id: 'mhs-absensi', label: 'Absensi', icon: ClipboardCheck },
  { id: 'mhs-jadwal', label: 'Jadwal Kuliah', icon: CalendarDays },
]

export function MahasiswaApp() {
  const { currentPage, setPage } = useUIStore()

  // Reset to default if invalid or stale
  // Auto-redirect dari 'mhs-tugas' (lama) ke 'mhs-pertemuan' (baru)
  useEffect(() => {
    const validIds = NAV_ITEMS.map((n) => n.id)
    if (!currentPage || !validIds.includes(currentPage)) {
      // Kalau user punya bookmark 'mhs-tugas', redirect ke 'mhs-pertemuan'
      if (currentPage === 'mhs-tugas') {
        setPage('mhs-pertemuan')
      } else {
        setPage('mhs-dashboard')
      }
    }
  }, [currentPage, setPage])

  const page = (() => {
    switch (currentPage) {
      case 'mhs-dashboard': return <MahasiswaDashboard />
      case 'mhs-pertemuan': return <MahasiswaPertemuan />
      case 'mhs-ujian': return <MahasiswaUjian />
      case 'mhs-absensi': return <MahasiswaAbsensi />
      case 'mhs-jadwal': return <MahasiswaJadwal />
      default: return <MahasiswaDashboard />
    }
  })()

  return (
    <DashboardShell navItems={NAV_ITEMS} roleLabel="Mahasiswa">
      {page}
    </DashboardShell>
  )
} 