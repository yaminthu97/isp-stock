import { requireRole } from '@/lib/dal'
import { readUploadedFile } from '@/lib/storage'

export async function GET(_request: Request, { params }: { params: Promise<{ filename: string }> }) {
  await requireRole('ADMIN', 'MANAGER')
  const { filename } = await params

  const file = await readUploadedFile('billing-exports', filename)
  if (!file) {
    return new Response('Not found', { status: 404 })
  }

  return new Response(new Uint8Array(file.data), {
    headers: {
      'Content-Type': file.mimeType,
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}
