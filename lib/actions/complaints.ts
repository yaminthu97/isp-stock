'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { requireUser, requireRole } from '@/lib/dal'
import { logAudit } from '@/lib/audit'
import { isSupportedUploadMimeType, saveUploadedFile } from '@/lib/storage'
import { extractComplaintFromImage } from '@/lib/services/extraction'
import { recordStockTransaction, InsufficientStockError } from '@/lib/services/stock'
import { moveSerial, registerAndInstallSerial, InvalidSerialTransitionError, DuplicateSerialError } from '@/lib/services/serials'
import { createComplaintSchema } from '@/schemas/complaint'
import type { Prisma } from '@/generated/prisma/client'

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024

export type ComplaintFormState = { error?: string; success?: boolean } | undefined

export async function createComplaintAction(_state: ComplaintFormState, formData: FormData): Promise<ComplaintFormState> {
  const user = await requireRole('ADMIN', 'MANAGER')

  const validated = createComplaintSchema.safeParse({
    workOrderNumber: formData.get('workOrderNumber'),
    description: formData.get('description'),
    reportedDate: formData.get('reportedDate') || undefined,
  })
  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? 'Invalid input.' }
  }
  const input = validated.data

  const job = await prisma.job.findUnique({ where: { workOrderNumber: input.workOrderNumber } })
  if (!job) return { error: `No job found with work order number "${input.workOrderNumber}".` }
  if (job.status !== 'COMPLETED') {
    return { error: 'Only a completed installation can have a complaint logged against it.' }
  }

  const complaint = await prisma.complaint.create({
    data: {
      jobId: job.id,
      description: input.description,
      reportedDate: input.reportedDate ? new Date(input.reportedDate) : new Date(),
      status: 'OPEN',
    },
  })

  await logAudit({
    userId: user.id,
    action: 'CREATE',
    entityType: 'Complaint',
    entityId: complaint.id,
    after: { jobId: job.id, status: complaint.status },
  })

  revalidatePath('/complaints')
  return { success: true }
}

export async function startComplaintAction(formData: FormData) {
  const user = await requireUser()
  const id = String(formData.get('id'))

  const complaint = await prisma.complaint.findUniqueOrThrow({ where: { id }, include: { job: true } })
  const canAct = user.role === 'ADMIN' || user.role === 'MANAGER' || (user.role === 'TEAM_LEADER' && user.teamId === complaint.job.assignedTeamId)
  if (!canAct || complaint.status !== 'OPEN') return

  await prisma.complaint.update({ where: { id }, data: { status: 'IN_PROGRESS' } })

  await logAudit({
    userId: user.id,
    action: 'START',
    entityType: 'Complaint',
    entityId: complaint.id,
    before: { status: complaint.status },
    after: { status: 'IN_PROGRESS' },
  })

  revalidatePath('/complaints')
  revalidatePath(`/complaints/${id}`)
}

export async function closeComplaintAction(formData: FormData) {
  const user = await requireRole('ADMIN', 'MANAGER')
  const id = String(formData.get('id'))

  const complaint = await prisma.complaint.findUniqueOrThrow({ where: { id } })
  if (complaint.status !== 'RESOLVED') return

  await prisma.complaint.update({ where: { id }, data: { status: 'CLOSED' } })

  await logAudit({
    userId: user.id,
    action: 'CLOSE',
    entityType: 'Complaint',
    entityId: complaint.id,
    before: { status: complaint.status },
    after: { status: 'CLOSED' },
  })

  revalidatePath('/complaints')
  revalidatePath(`/complaints/${id}`)
}

class OldSerialError extends Error {}

// Shared by resolveComplaintAction (live, on an already-open Complaint) and
// confirmComplaintImportAction (retroactive, Complaint created fresh in the
// same transaction) — parses the same Materials Used table convention as
// the job-completion / import-confirm forms (qty_<materialId>, Drop Cable's
// drum-derived quantity, serial_<materialId> rows) plus an optional
// faulty-serial swap, and writes every resulting ledger row.
async function applyComplaintResolution(
  tx: Prisma.TransactionClient,
  params: { complaintId: string; jobId: string; teamId: string; userId: string; formData: FormData }
) {
  const { complaintId, jobId, teamId, userId, formData } = params

  const quantityMaterials = await tx.material.findMany({ where: { trackingType: 'QUANTITY', isActive: true } })
  const materialLines: { materialId: string; quantity: number; cableDrumNo?: string; cableDrumMeterBefore?: number; cableDrumMeterAfter?: number }[] = []
  for (const material of quantityMaterials) {
    if (material.code === 'A7') {
      const drumBeforeRaw = formData.get('cableDrumMeterBefore')
      const drumAfterRaw = formData.get('cableDrumMeterAfter')
      const drumNoRaw = formData.get('cableDrumNo')
      const before = drumBeforeRaw ? Number(drumBeforeRaw) : undefined
      const after = drumAfterRaw ? Number(drumAfterRaw) : undefined
      if (before == null || after == null || !Number.isFinite(before) || !Number.isFinite(after) || before <= after) continue
      materialLines.push({
        materialId: material.id,
        quantity: before - after,
        cableDrumNo: drumNoRaw ? String(drumNoRaw) : undefined,
        cableDrumMeterBefore: before,
        cableDrumMeterAfter: after,
      })
      continue
    }
    const raw = formData.get(`qty_${material.id}`)
    const quantity = raw ? Number(raw) : 0
    if (!Number.isFinite(quantity) || quantity <= 0) continue
    materialLines.push({ materialId: material.id, quantity })
  }

  const serialMaterialsList = await tx.material.findMany({ where: { trackingType: 'SERIAL', isActive: true } })
  const serialLines: { materialId: string; serialNumber: string; existing: { id: string; materialId: string } | null }[] = []
  for (const material of serialMaterialsList) {
    const raw = formData.get(`serial_${material.id}`)
    const serialNumber = raw ? String(raw).trim() : ''
    if (!serialNumber) continue
    const existing = await tx.materialSerial.findUnique({ where: { serialNumber } })
    serialLines.push({ materialId: material.id, serialNumber, existing })
  }

  const oldSerialNumber = (formData.get('oldSerialNumber') as string | null)?.trim() || undefined
  const oldSerialAction = (formData.get('oldSerialAction') as string | null) || undefined
  let oldSerial: { id: string; status: string; currentJobId: string | null } | null = null
  if (oldSerialNumber) {
    if (oldSerialAction !== 'DAMAGED' && oldSerialAction !== 'LOST') {
      throw new OldSerialError('Choose whether the faulty unit is damaged or lost.')
    }
    oldSerial = await tx.materialSerial.findUnique({ where: { serialNumber: oldSerialNumber } })
    if (!oldSerial) throw new OldSerialError(`Serial ${oldSerialNumber} was not found.`)
    if (oldSerial.status !== 'INSTALLED' || oldSerial.currentJobId !== jobId) {
      throw new OldSerialError(`Serial ${oldSerialNumber} is not currently installed on this job.`)
    }
  }

  for (const line of materialLines) {
    await recordStockTransaction({ type: 'COMPLAINT_USE', materialId: line.materialId, teamId, complaintId, quantity: line.quantity }, userId, tx)
    await tx.complaintMaterial.create({ data: { complaintId, materialId: line.materialId, quantity: line.quantity } })
  }

  for (const line of serialLines) {
    if (line.existing) {
      await moveSerial({ type: 'COMPLAINT_INSTALL', serialId: line.existing.id, jobId, teamId, complaintId }, userId, tx)
      await tx.complaintMaterial.create({ data: { complaintId, materialId: line.existing.materialId, serialId: line.existing.id, quantity: 1 } })
    } else {
      const { serial: newSerial } = await registerAndInstallSerial({ materialId: line.materialId, serialNumber: line.serialNumber, jobId, teamId, complaintId }, userId, tx)
      await tx.complaintMaterial.create({ data: { complaintId, materialId: newSerial.materialId, serialId: newSerial.id, quantity: 1 } })
    }
  }

  if (oldSerial && (oldSerialAction === 'DAMAGED' || oldSerialAction === 'LOST')) {
    await moveSerial({ type: oldSerialAction, serialId: oldSerial.id, complaintId }, userId, tx)
  }
}

export type ResolveComplaintState = { error?: string } | undefined

export async function resolveComplaintAction(_state: ResolveComplaintState, formData: FormData): Promise<ResolveComplaintState> {
  const user = await requireUser()
  const complaintId = String(formData.get('complaintId'))

  const complaint = await prisma.complaint.findUnique({ where: { id: complaintId }, include: { job: true } })
  if (!complaint) return { error: 'Complaint not found.' }

  const canAct = user.role === 'ADMIN' || user.role === 'MANAGER' || (user.role === 'TEAM_LEADER' && user.teamId === complaint.job.assignedTeamId)
  if (!canAct) return { error: 'You are not authorized to resolve this complaint.' }
  if (complaint.status !== 'OPEN' && complaint.status !== 'IN_PROGRESS') {
    return { error: `Cannot resolve a complaint with status ${complaint.status}.` }
  }
  const teamId = complaint.job.assignedTeamId
  if (!teamId) return { error: 'The original job has no assigned team.' }

  try {
    await prisma.$transaction(async (tx) => {
      await applyComplaintResolution(tx, { complaintId: complaint.id, jobId: complaint.jobId, teamId, userId: user.id, formData })
      await tx.complaint.update({ where: { id: complaint.id }, data: { status: 'RESOLVED', resolvedDate: new Date() } })
    })

    await logAudit({ userId: user.id, action: 'RESOLVE', entityType: 'Complaint', entityId: complaint.id, after: { status: 'RESOLVED' } })
    revalidatePath('/complaints')
    revalidatePath(`/complaints/${complaintId}`)
  } catch (error) {
    if (error instanceof InsufficientStockError) return { error: error.message }
    if (error instanceof InvalidSerialTransitionError) return { error: error.message }
    if (error instanceof DuplicateSerialError) return { error: error.message }
    if (error instanceof OldSerialError) return { error: error.message }
    throw error
  }

  return undefined
}

export type UploadFormState = { error?: string } | undefined

export async function uploadComplaintDocumentAction(_state: UploadFormState, formData: FormData): Promise<UploadFormState> {
  const user = await requireUser()
  if (user.role !== 'ADMIN' && user.role !== 'MANAGER') {
    return { error: 'You are not authorized to import complaint forms.' }
  }

  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0) {
    return { error: 'Choose a photo of the completed complaint/repair form.' }
  }
  if (!isSupportedUploadMimeType(file.type)) {
    return { error: 'Only JPEG, PNG, or WEBP photos are supported.' }
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { error: 'File is too large (max 15 MB).' }
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const { fileUrl } = await saveUploadedFile(buffer, file.type, 'source-documents')

  const extracted = await extractComplaintFromImage(buffer, file.type)

  const sourceDocument = await prisma.sourceDocument.create({
    data: {
      fileUrl,
      uploadedByUserId: user.id,
      status: extracted ? 'EXTRACTED' : 'FAILED',
      ocrText: extracted?.rawTranscription,
      llmExtractedJson: extracted ? JSON.stringify(extracted) : undefined,
    },
  })

  await logAudit({
    userId: user.id,
    action: 'UPLOAD',
    entityType: 'SourceDocument',
    entityId: sourceDocument.id,
    after: { fileUrl, status: sourceDocument.status, kind: 'complaint' },
  })

  revalidatePath('/complaints')
  redirect(`/complaints/import/${sourceDocument.id}`)
}

export type ConfirmComplaintImportState = { error?: string } | undefined

export async function confirmComplaintImportAction(_state: ConfirmComplaintImportState, formData: FormData): Promise<ConfirmComplaintImportState> {
  const user = await requireUser()
  if (user.role !== 'ADMIN' && user.role !== 'MANAGER') {
    return { error: 'You are not authorized to confirm complaint imports.' }
  }

  const sourceDocumentId = String(formData.get('sourceDocumentId'))
  const workOrderNumber = String(formData.get('workOrderNumber') || '').trim()
  const description = String(formData.get('description') || '').trim() || 'Imported from repair/complaint form.'
  const reportedDateRaw = formData.get('reportedDate')

  if (!workOrderNumber) return { error: 'Work order number is required.' }

  const job = await prisma.job.findUnique({ where: { workOrderNumber } })
  if (!job) return { error: `No job found with work order number "${workOrderNumber}".` }
  if (job.status !== 'COMPLETED') return { error: 'Only a completed installation can have a complaint logged against it.' }
  if (!job.assignedTeamId) return { error: 'The original job has no assigned team.' }
  const teamId = job.assignedTeamId

  let complaintId: string | undefined
  try {
    const complaint = await prisma.$transaction(async (tx) => {
      const created = await tx.complaint.create({
        data: {
          jobId: job.id,
          description,
          reportedDate: reportedDateRaw ? new Date(String(reportedDateRaw)) : new Date(),
          status: 'RESOLVED',
          resolvedDate: new Date(),
          sourceDocumentId,
        },
      })

      await applyComplaintResolution(tx, { complaintId: created.id, jobId: job.id, teamId, userId: user.id, formData })
      await tx.sourceDocument.update({ where: { id: sourceDocumentId }, data: { status: 'CONFIRMED' } })

      return created
    })
    complaintId = complaint.id

    await logAudit({
      userId: user.id,
      action: 'CONFIRM',
      entityType: 'Complaint',
      entityId: complaint.id,
      after: { jobId: job.id, status: 'RESOLVED' },
    })

    revalidatePath('/complaints')
  } catch (error) {
    if (error instanceof InsufficientStockError) return { error: error.message }
    if (error instanceof InvalidSerialTransitionError) return { error: error.message }
    if (error instanceof DuplicateSerialError) return { error: error.message }
    if (error instanceof OldSerialError) return { error: error.message }
    if (error instanceof Error && 'code' in error && error.code === 'P2002') {
      return { error: 'This document has already been used to create a complaint.' }
    }
    throw error
  }

  redirect(`/complaints/${complaintId}`)
}
