import 'server-only'
import { randomUUID } from 'crypto'
import { mkdir, readFile, writeFile } from 'fs/promises'
import path from 'path'

// Local disk storage for uploaded photos during development, per
// PROJECT-SPEC.md ("UploadThing or local storage during development").
// Each category gets its own subdirectory and its own serving route
// (app/api/uploads/<category>/[filename]) so access can be gated per kind
// of upload if that's ever needed.
const UPLOAD_ROOT = path.join(process.cwd(), 'uploads')
export type UploadCategory = 'source-documents' | 'job-photos' | 'billing-exports'

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export function isSupportedUploadMimeType(mimeType: string): boolean {
  return mimeType in EXTENSION_BY_MIME
}

export async function saveUploadedFile(buffer: Buffer, mimeType: string, category: UploadCategory): Promise<{ fileUrl: string }> {
  const dir = path.join(UPLOAD_ROOT, category)
  await mkdir(dir, { recursive: true })
  const extension = EXTENSION_BY_MIME[mimeType] ?? 'bin'
  const filename = `${randomUUID()}.${extension}`
  await writeFile(path.join(dir, filename), buffer)
  return { fileUrl: `/api/uploads/${category}/${filename}` }
}

// For server-generated files (e.g. a billing export .xlsx) rather than
// user uploads — the extension is whatever the caller says it is, not
// looked up from a fixed image mime map.
export async function saveGeneratedFile(buffer: Buffer, extension: string, category: UploadCategory): Promise<{ fileUrl: string }> {
  const dir = path.join(UPLOAD_ROOT, category)
  await mkdir(dir, { recursive: true })
  const filename = `${randomUUID()}.${extension}`
  await writeFile(path.join(dir, filename), buffer)
  return { fileUrl: `/api/uploads/${category}/${filename}` }
}

const GENERATED_MIME_BY_EXTENSION: Record<string, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}

// Resolves a fileUrl produced by saveUploadedFile/saveGeneratedFile back to
// bytes + mime type, guarding against path traversal since the segment
// comes from a URL.
export async function readUploadedFile(category: UploadCategory, filename: string): Promise<{ data: Buffer; mimeType: string } | null> {
  const safeName = path.basename(filename)
  if (safeName !== filename) return null
  const dir = path.join(UPLOAD_ROOT, category)
  const absolutePath = path.join(dir, safeName)
  if (!absolutePath.startsWith(dir)) return null

  const extension = path.extname(safeName).slice(1).toLowerCase()
  const mimeType =
    Object.entries(EXTENSION_BY_MIME).find(([, ext]) => ext === extension)?.[0] ?? GENERATED_MIME_BY_EXTENSION[extension]
  if (!mimeType) return null

  try {
    const data = await readFile(absolutePath)
    return { data, mimeType }
  } catch {
    return null
  }
}
