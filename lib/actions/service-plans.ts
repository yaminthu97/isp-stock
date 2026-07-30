'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/dal'
import { createServicePlanSchema, updateServicePlanSchema } from '@/schemas/service-plan'
import { logAudit } from '@/lib/audit'

export type ServicePlanFormState = { error?: string; success?: boolean } | undefined

export async function createServicePlanAction(
  _state: ServicePlanFormState,
  formData: FormData
): Promise<ServicePlanFormState> {
  const user = await requireRole('ADMIN', 'MANAGER')

  const validated = createServicePlanSchema.safeParse({
    label: formData.get('label'),
    mbps: formData.get('mbps'),
    amount: formData.get('amount'),
  })

  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? 'Invalid input.' }
  }

  const existing = await prisma.servicePlan.findUnique({ where: { label: validated.data.label } })
  if (existing) {
    return { error: 'A plan with this label already exists.' }
  }

  const plan = await prisma.servicePlan.create({ data: validated.data })

  await logAudit({
    userId: user.id,
    action: 'CREATE',
    entityType: 'ServicePlan',
    entityId: plan.id,
    after: validated.data,
  })

  revalidatePath('/billing')
  return { success: true }
}

export async function updateServicePlanAction(
  _state: ServicePlanFormState,
  formData: FormData
): Promise<ServicePlanFormState> {
  const user = await requireRole('ADMIN', 'MANAGER')

  const validated = updateServicePlanSchema.safeParse({
    id: formData.get('id'),
    mbps: formData.get('mbps'),
    amount: formData.get('amount'),
  })

  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? 'Invalid input.' }
  }

  const { id, ...data } = validated.data
  const before = await prisma.servicePlan.findUniqueOrThrow({ where: { id } })
  const plan = await prisma.servicePlan.update({ where: { id }, data })

  await logAudit({
    userId: user.id,
    action: 'UPDATE',
    entityType: 'ServicePlan',
    entityId: plan.id,
    before: { mbps: before.mbps, amount: before.amount },
    after: data,
  })

  revalidatePath('/billing')
  return { success: true }
}

export async function toggleServicePlanActiveAction(formData: FormData) {
  const user = await requireRole('ADMIN', 'MANAGER')
  const id = String(formData.get('id'))

  const before = await prisma.servicePlan.findUniqueOrThrow({ where: { id } })
  const plan = await prisma.servicePlan.update({
    where: { id },
    data: { isActive: !before.isActive },
  })

  await logAudit({
    userId: user.id,
    action: plan.isActive ? 'ACTIVATE' : 'DEACTIVATE',
    entityType: 'ServicePlan',
    entityId: plan.id,
    before: { isActive: before.isActive },
    after: { isActive: plan.isActive },
  })

  revalidatePath('/billing')
}
