import path from 'path'

type UploadSubdir = 'tugas' | 'materi' | 'absensi' | 'submissions'

export function getUploadDir(subdir: UploadSubdir): string {
  if (process.env.NODE_ENV === 'production') {
    return `/tmp/uploads/${subdir}`
  }
  return path.join(process.cwd(), 'uploads', subdir)
}

// Helper untuk dapat full disk path dari filePath (yang disimpan di DB)
// filePath format: /uploads/tugas/123-file.pdf
// Return: /tmp/uploads/tugas/123-file.pdf (production) atau cwd/uploads/tugas/123-file.pdf (dev)
export function getDiskPathFromFilePath(filePath: string): string {
  // filePath: /uploads/tugas/123-file.pdf → extract subdir + filename
  // Format: /uploads/<subdir>/<filename>
  const parts = filePath.split('/')
  if (parts.length >= 4 && parts[1] === 'uploads') {
    const subdir = parts[2] as UploadSubdir
    const filename = parts.slice(3).join('/')
    return path.join(getUploadDir(subdir), filename)
  }
  // Fallback: pakai path apa adanya
  return filePath
} 