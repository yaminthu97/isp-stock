'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { requireUser, requireRole } from '@/lib/dal'
import { logAudit } from '@/lib/audit'
import { isSupportedUploadMimeType, saveUploadedFile } from '@/lib/storage'
import { recordStockTransaction, InsufficientStockError } from '@/lib/services/stock'
import { moveSerial, registerAndInstallSerial, InvalidSerialTransitionError, DuplicateSerialError } from '@/lib/services/serials'
import { createJobSchema, assignJobSchema } from '@/schemas/job'

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024
const ASSIGNABLE_STATUSES = ['PENDING', 'ASSIGNED'] as const

export type JobFormState = { error?: string; success?: boolean } | undefined

export async function createJobAction(_state: JobFormState, formData: FormData): Promise<JobFormState> {
  const user = await requireRole('ADMIN', 'MANAGER')

  const validated = createJobSchema.safeParse({
    workOrderNumber: formData.get('workOrderNumber'),
    customerName: formData.get('customerName'),
    phone: formData.get('phone') || undefined,
    address: formData.get('address') || undefined,
    township: formData.get('township') || undefined,
    servicePlanId: formData.get('servicePlanId') || undefined,
    package: formData.get('package') || undefined,
    amount: formData.get('amount') || undefined,
    installationType: formData.get('installationType') || undefined,
    appointmentDate: formData.get('appointmentDate') || undefined,
    notes: formData.get('notes') || undefined,
    teamId: formData.get('teamId') || undefined,
    assignedInstallerId: formData.get('assignedInstallerId') || undefined,
  })

  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? 'Invalid input.' }
  }
  const input = validated.data

  if (input.servicePlanId) {
    const plan = await prisma.servicePlan.findUnique({ where: { id: input.servicePlanId } })
    if (!plan) return { error: 'Select a valid service plan.' }
  }

  let team = null
  if (input.teamId) {
    team = await prisma.team.findUnique({ where: { id: input.teamId } })
    if (!team || !team.isActive) return { error: 'Select a valid team.' }
  }

  if (input.assignedInstallerId) {
    if (!team) return { error: 'Select a team before assigning an installer.' }
    const installer = await prisma.user.findUnique({ where: { id: input.assignedInstallerId } })
    if (!installer || !installer.isActive || installer.teamId !== team.id) {
      return { error: 'The selected installer must be an active member of the assigned team.' }
    }
  }

  const existing = await prisma.job.findUnique({ where: { workOrderNumber: input.workOrderNumber } })
  if (existing) {
    return { error: `A job with work order number "${input.workOrderNumber}" already exists.` }
  }

  const job = await prisma.job.create({
    data: {
      workOrderNumber: input.workOrderNumber,
      customerName: input.customerName,
      phone: input.phone,
      address: input.address,
      township: input.township,
      servicePlanId: input.servicePlanId,
      package: input.package,
      amount: input.amount,
      installationType: input.installationType,
      appointmentDate: input.appointmentDate ? new Date(input.appointmentDate) : undefined,
      notes: input.notes,
      status: team ? 'ASSIGNED' : 'PENDING',
      assignedTeamId: team?.id,
      assignedInstallerId: input.assignedInstallerId,
    },
  })

  await logAudit({
    userId: user.id,
    action: 'CREATE',
    entityType: 'Job',
    entityId: job.id,
    after: { workOrderNumber: job.workOrderNumber, status: job.status, assignedTeamId: job.assignedTeamId },
  })

  revalidatePath('/jobs')
  return { success: true }
}

export async function assignJobAction(_state: JobFormState, formData: FormData): Promise<JobFormState> {
  const user = await requireRole('ADMIN', 'MANAGER')

  const validated = assignJobSchema.safeParse({
    id: formData.get('id'),
    teamId: formData.get('teamId'),
    assignedInstallerId: formData.get('assignedInstallerId') || undefined,
  })

  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? 'Invalid input.' }
  }
  const input = validated.data

  const job = await prisma.job.findUnique({ where: { id: input.id } })
  if (!job) return { error: 'Job not found.' }
  if (!ASSIGNABLE_STATUSES.includes(job.status as (typeof ASSIGNABLE_STATUSES)[number])) {
    return { error: `Cannot assign a job with status ${job.status}.` }
  }

  const team = await prisma.team.findUnique({ where: { id: input.teamId } })
  if (!team || !team.isActive) return { error: 'Select a valid team.' }

  if (input.assignedInstallerId) {
    const installer = await prisma.user.findUnique({ where: { id: input.assignedInstallerId } })
    if (!installer || !installer.isActive || installer.teamId !== team.id) {
      return { error: 'The selected installer must be an active member of the assigned team.' }
    }
  }

  const updated = await prisma.job.update({
    where: { id: job.id },
    data: { assignedTeamId: team.id, assignedInstallerId: input.assignedInstallerId, status: 'ASSIGNED' },
  })

  await logAudit({
    userId: user.id,
    action: 'ASSIGN',
    entityType: 'Job',
    entityId: job.id,
    before: { assignedTeamId: job.assignedTeamId, assignedInstallerId: job.assignedInstallerId, status: job.status },
    after: { assignedTeamId: updated.assignedTeamId, assignedInstallerId: updated.assignedInstallerId, status: updated.status },
  })

  revalidatePath('/jobs')
  return { success: true }
}

export async function cancelJobAction(formData: FormData) {
  const user = await requireRole('ADMIN', 'MANAGER')
  const id = String(formData.get('id'))

  const job = await prisma.job.findUniqueOrThrow({ where: { id } })
  if (job.status === 'COMPLETED' || job.status === 'CANCELLED') {
    return
  }

  await prisma.job.update({ where: { id }, data: { status: 'CANCELLED' } })

  await logAudit({
    userId: user.id,
    action: 'CANCEL',
    entityType: 'Job',
    entityId: job.id,
    before: { status: job.status },
    after: { status: 'CANCELLED' },
  })

  revalidatePath('/jobs')
}

export async function startJobAction(formData: FormData) {
  const user = await requireUser()
  const id = String(formData.get('id'))

  const job = await prisma.job.findUniqueOrThrow({ where: { id } })
  const canAct = user.role === 'ADMIN' || user.role === 'MANAGER' || (user.role === 'TEAM_LEADER' && user.teamId === job.assignedTeamId)
  if (!canAct || job.status !== 'ASSIGNED') {
    return
  }

  await prisma.job.update({ where: { id }, data: { status: 'IN_PROGRESS' } })

  await logAudit({
    userId: user.id,
    action: 'START',
    entityType: 'Job',
    entityId: job.id,
    before: { status: job.status },
    after: { status: 'IN_PROGRESS' },
  })

  revalidatePath('/jobs')
  revalidatePath(`/jobs/${id}`)
}

export type CompleteJobState = { error?: string } | undefined

export async function completeJobAction(_state: CompleteJobState, formData: FormData): Promise<CompleteJobState> {
  const user = await requireUser()
  const jobId = String(formData.get('jobId'))

  const job = await prisma.job.findUnique({ where: { id: jobId } })
  if (!job) return { error: 'Job not found.' }

  const canAct = user.role === 'ADMIN' || user.role === 'MANAGER' || (user.role === 'TEAM_LEADER' && user.teamId === job.assignedTeamId)
  if (!canAct) return { error: 'You are not authorized to complete this job.' }
  if (job.status !== 'ASSIGNED' && job.status !== 'IN_PROGRESS') {
    return { error: `Cannot complete a job with status ${job.status}.` }
  }
  if (!job.assignedTeamId) return { error: 'This job has no assigned team.' }
  const teamId = job.assignedTeamId

  // Same qty_<materialId> convention as the work-order-import confirm form
  // (lib/actions/imports.ts) — read directly off the real Material Master
  // rather than a fixed field list. Drop Cable (A7) is the exception: usage
  // is the drum's running meter counter difference (before − after), not a
  // manually typed quantity.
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

  // Serial-tracked materials are rows in the same Materials Used table,
  // each with its own serial_<materialId> field instead of a quantity.
  const serialMaterialsList = await prisma.material.findMany({ where: { trackingType: 'SERIAL', isActive: true } })
  const serialLines: { materialId: string; serialNumber: string; existing: { id: string; materialId: string } | null }[] = []
  for (const material of serialMaterialsList) {
    const raw = formData.get(`serial_${material.id}`)
    const serialNumber = raw ? String(raw).trim() : ''
    if (!serialNumber) continue
    const existing = await prisma.materialSerial.findUnique({ where: { serialNumber } })
    serialLines.push({ materialId: material.id, serialNumber, existing })
  }

  // Photos are saved to disk before the transaction (disk IO isn't
  // transactional) — if the transaction below fails, these become orphan
  // files, same trade-off already accepted for source-document uploads.
  const photoFiles = formData.getAll('photos').filter((f): f is File => f instanceof File && f.size > 0)
  const photoUrls: string[] = []
  for (const file of photoFiles) {
    if (!isSupportedUploadMimeType(file.type)) return { error: 'Only JPEG, PNG, or WEBP photos are supported.' }
    if (file.size > MAX_UPLOAD_BYTES) return { error: 'One of the photos is too large (max 15 MB).' }
    const buffer = Buffer.from(await file.arrayBuffer())
    const { fileUrl } = await saveUploadedFile(buffer, file.type, 'job-photos')
    photoUrls.push(fileUrl)
  }

  try {
    await prisma.$transaction(async (tx) => {
      for (const line of materialLines) {
        await recordStockTransaction(
          { type: 'INSTALL', materialId: line.materialId, teamId, jobId: job.id, quantity: line.quantity },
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
          await moveSerial({ type: 'INSTALL', serialId: line.existing.id, jobId: job.id, teamId }, user.id, tx)
          await tx.jobMaterial.create({
            data: { jobId: job.id, materialId: line.existing.materialId, serialId: line.existing.id, quantity: 1 },
          })
        } else {
          const { serial: newSerial } = await registerAndInstallSerial(
            { materialId: line.materialId, serialNumber: line.serialNumber, jobId: job.id, teamId },
            user.id,
            tx
          )
          await tx.jobMaterial.create({
            data: { jobId: job.id, materialId: newSerial.materialId, serialId: newSerial.id, quantity: 1 },
          })
        }
      }

      for (const fileUrl of photoUrls) {
        await tx.jobPhoto.create({ data: { jobId: job.id, fileUrl, uploadedByUserId: user.id } })
      }

      await tx.job.update({ where: { id: job.id }, data: { status: 'COMPLETED', activationDate: new Date() } })
    })

    await logAudit({
      userId: user.id,
      action: 'COMPLETE',
      entityType: 'Job',
      entityId: job.id,
      after: { status: 'COMPLETED' },
    })

    revalidatePath('/jobs')
  } catch (error) {
    if (error instanceof InsufficientStockError) return { error: error.message }
    if (error instanceof InvalidSerialTransitionError) return { error: error.message }
    if (error instanceof DuplicateSerialError) return { error: error.message }
    throw error
  }

  redirect('/jobs')
}
