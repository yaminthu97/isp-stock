'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/dal'
import { createMaterialSchema, updateMaterialSchema } from '@/schemas/material'
import { logAudit } from '@/lib/audit'

export type MaterialFormState = { error?: string; success?: boolean } | undefined

export async function createMaterialAction(
  _state: MaterialFormState,
  formData: FormData
): Promise<MaterialFormState> {
  const user = await requireRole('ADMIN', 'MANAGER')

  const validated = createMaterialSchema.safeParse({
    code: formData.get('code'),
    name: formData.get('name'),
    trackingType: formData.get('trackingType'),
    unit: formData.get('unit'),
  })

  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? 'Invalid input.' }
  }

  const existing = await prisma.material.findUnique({ where: { code: validated.data.code } })
  if (existing) {
    return { error: 'A material with this code already exists.' }
  }

  const material = await prisma.material.create({ data: validated.data })

  await logAudit({
    userId: user.id,
    action: 'CREATE',
    entityType: 'Material',
    entityId: material.id,
    after: validated.data,
  })

  revalidatePath('/materials')
  return { success: true }
}

export async function updateMaterialAction(
  _state: MaterialFormState,
  formData: FormData
): Promise<MaterialFormState> {
  const user = await requireRole('ADMIN', 'MANAGER')

  const validated = updateMaterialSchema.safeParse({
    id: formData.get('id'),
    name: formData.get('name'),
    trackingType: formData.get('trackingType'),
    unit: formData.get('unit'),
  })

  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? 'Invalid input.' }
  }

  const { id, ...data } = validated.data
  const before = await prisma.material.findUniqueOrThrow({ where: { id } })
  const material = await prisma.material.update({ where: { id }, data })

  await logAudit({
    userId: user.id,
    action: 'UPDATE',
    entityType: 'Material',
    entityId: material.id,
    before: { name: before.name, trackingType: before.trackingType, unit: before.unit },
    after: data,
  })

  revalidatePath('/materials')
  return { success: true }
}

export async function toggleMaterialActiveAction(formData: FormData) {
  const user = await requireRole('ADMIN', 'MANAGER')
  const id = String(formData.get('id'))

  const before = await prisma.material.findUniqueOrThrow({ where: { id } })
  const material = await prisma.material.update({
    where: { id },
    data: { isActive: !before.isActive },
  })

  await logAudit({
    userId: user.id,
    action: material.isActive ? 'ACTIVATE' : 'DEACTIVATE',
    entityType: 'Material',
    entityId: material.id,
    before: { isActive: before.isActive },
    after: { isActive: material.isActive },
  })

  revalidatePath('/materials')
}
