'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { requireUser } from '@/lib/dal'
import { logAudit } from '@/lib/audit'
import { isSupportedUploadMimeType, saveUploadedFile } from '@/lib/storage'
import { extractWorkOrderFromImage } from '@/lib/services/extraction'
import { recordStockTransaction, InsufficientStockError } from '@/lib/services/stock'
import { moveSerial, registerAndInstallSerial, InvalidSerialTransitionError, DuplicateSerialError } from '@/lib/services/serials'
import { confirmWorkOrderSchema } from '@/schemas/work-order'

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024

export type UploadFormState = { error?: string } | undefined

export async function uploadSourceDocumentAction(_state: UploadFormState, formData: FormData): Promise<UploadFormState> {
  const user = await requireUser()
  if (user.role !== 'ADMIN' && user.role !== 'MANAGER') {
    return { error: 'You are not authorized to import work orders.' }
  }

  const file = formData.get('file')
  if (!(file instanceof File) || file.size === 0) {
    return { error: 'Choose a photo of the completed installation form.' }
  }
  if (!isSupportedUploadMimeType(file.type)) {
    return { error: 'Only JPEG, PNG, or WEBP photos are supported.' }
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { error: 'File is too large (max 15 MB).' }
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  const { fileUrl } = await saveUploadedFile(buffer, file.type, 'source-documents')

  const extracted = await extractWorkOrderFromImage(buffer, file.type)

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
    after: { fileUrl, status: sourceDocument.status },
  })

  revalidatePath('/imports')
  redirect(`/imports/${sourceDocument.id}`)
}

export type ConfirmFormState = { error?: string } | undefined

export async function confirmWorkOrderAction(_state: ConfirmFormState, formData: FormData): Promise<ConfirmFormState> {
  const user = await requireUser()
  if (user.role !== 'ADMIN' && user.role !== 'MANAGER') {
    return { error: 'You are not authorized to confirm work orders.' }
  }

  const validated = confirmWorkOrderSchema.safeParse({
    sourceDocumentId: formData.get('sourceDocumentId'),
    customerName: formData.get('customerName'),
    phone: formData.get('phone') || undefined,
    address: formData.get('address') || undefined,
    township: formData.get('township') || undefined,
    servicePlanId: formData.get('servicePlanId') || undefined,
    workOrderNumber: formData.get('workOrderNumber'),
    activationDate: formData.get('activationDate') || undefined,
    teamId: formData.get('teamId'),
    installationType: formData.get('installationType') || undefined,
    notes: formData.get('notes') || undefined,
  })

  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? 'Invalid input.' }
  }
  const input = validated.data

  const team = await prisma.team.findUnique({ where: { id: input.teamId } })
  if (!team || !team.isActive) {
    return { error: 'Select a valid team.' }
  }

  // Package/price are no longer freely typed — they're always copied from
  // the selected ServicePlan, so the two can never drift out of sync.
  let jobPackage: string | undefined
  let jobAmount: number | undefined
  if (input.servicePlanId) {
    const plan = await prisma.servicePlan.findUnique({ where: { id: input.servicePlanId } })
    if (!plan) return { error: 'Select a valid service plan.' }
    jobPackage = plan.label
    jobAmount = plan.amount
  }

  // Quantity-tracked materials come in as qty_<materialId>, read directly
  // off the real Material Master rather than a fixed field list, so it
  // stays correct if materials are added later. Drop Cable (A7) is the one
  // exception: instead of a manually typed quantity, its usage is the drum's
  // running meter counter difference (before − after), the same number
  // written on the paper form's "Drop cable length" line.
  const quantityMaterials = await prisma.material.findMany({ where: { trackingType: 'QUANTITY', isActive: true } })
  const materialLines: {
    materialId: string
    quantity: number
    cableDrumNo?: string
    cableDrumMeterBefore?: number
    cableDrumMeterAfter?: number
  }[] = []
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

  // Serial-tracked materials (ONU / ONU Dual) are rows in the same
  // Materials Used table, each with its own serial_<materialId> field
  // instead of a quantity — most are handwritten on the paper form and
  // entered here for the first time, not pre-registered beforehand. An
  // existing serial gets installed normally; a new one is registered and
  // installed in the same transaction (see registerAndInstallSerial).
  const serialMaterialsList = await prisma.material.findMany({ where: { trackingType: 'SERIAL', isActive: true } })
  const serialLines: { materialId: string; serialNumber: string; existing: { id: string; materialId: string } | null }[] = []
  for (const material of serialMaterialsList) {
    const raw = formData.get(`serial_${material.id}`)
    const serialNumber = raw ? String(raw).trim() : ''
    if (!serialNumber) continue
    const existing = await prisma.materialSerial.findUnique({ where: { serialNumber } })
    serialLines.push({ materialId: material.id, serialNumber, existing })
  }

  try {
    const job = await prisma.$transaction(async (tx) => {
      const job = await tx.job.create({
        data: {
          workOrderNumber: input.workOrderNumber,
          customerName: input.customerName,
          phone: input.phone,
          address: input.address,
          township: input.township,
          servicePlanId: input.servicePlanId,
          package: jobPackage,
          amount: jobAmount,
          installationType: input.installationType,
          notes: input.notes,
          status: 'COMPLETED',
          assignedTeamId: team.id,
          sourceDocumentId: input.sourceDocumentId,
          activationDate: input.activationDate ? new Date(input.activationDate) : undefined,
          appointmentDate: input.activationDate ? new Date(input.activationDate) : undefined,
        },
      })

      for (const line of materialLines) {
        await recordStockTransaction(
          { type: 'INSTALL', materialId: line.materialId, teamId: team.id, jobId: job.id, quantity: line.quantity },
          user.id,
          tx
        )
        await tx.jobMaterial.create({
          data: {
            jobId: job.id,
            materialId: line.materialId,
            quantity: line.quantity,
            cableLength: line.cableDrumMeterBefore != null ? line.quantity : undefined,
            cableDrumNo: line.cableDrumNo,
            cableDrumMeterBefore: line.cableDrumMeterBefore,
            cableDrumMeterAfter: line.cableDrumMeterAfter,
          },
        })
      }

      for (const line of serialLines) {
        if (line.existing) {
          await moveSerial({ type: 'INSTALL', serialId: line.existing.id, jobId: job.id, teamId: team.id }, user.id, tx)
          await tx.jobMaterial.create({
            data: { jobId: job.id, materialId: line.existing.materialId, serialId: line.existing.id, quantity: 1 },
          })
        } else {
          const { serial: newSerial } = await registerAndInstallSerial(
            { materialId: line.materialId, serialNumber: line.serialNumber, jobId: job.id, teamId: team.id },
            user.id,
            tx
          )
          await tx.jobMaterial.create({
            data: { jobId: job.id, materialId: newSerial.materialId, serialId: newSerial.id, quantity: 1 },
          })
        }
      }

      await tx.sourceDocument.update({ where: { id: input.sourceDocumentId }, data: { status: 'CONFIRMED' } })

      return job
    })

    await logAudit({
      userId: user.id,
      action: 'CONFIRM',
      entityType: 'Job',
      entityId: job.id,
      after: { workOrderNumber: job.workOrderNumber, status: job.status },
    })

    revalidatePath('/imports')
  } catch (error) {
    if (error instanceof InsufficientStockError) return { error: error.message }
    if (error instanceof InvalidSerialTransitionError) return { error: error.message }
    if (error instanceof DuplicateSerialError) return { error: error.message }
    if (error instanceof Error && 'code' in error && error.code === 'P2002') {
      const target = 'meta' in error && error.meta && typeof error.meta === 'object' ? String((error.meta as { target?: unknown }).target ?? '') : ''
      if (target.includes('sourceDocumentId')) {
        return { error: 'This document has already been used to create a job.' }
      }
      return { error: `A job with work order number "${input.workOrderNumber}" already exists.` }
    }
    throw error
  }

  redirect('/imports')
}
