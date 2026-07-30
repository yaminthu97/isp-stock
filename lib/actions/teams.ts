'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/dal'
import { createTeamSchema, updateTeamSchema } from '@/schemas/team'
import { logAudit } from '@/lib/audit'

export type TeamFormState = { error?: string; success?: boolean } | undefined

export async function createTeamAction(_state: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const user = await requireRole('ADMIN', 'MANAGER')

  const validated = createTeamSchema.safeParse({
    code: formData.get('code'),
    name: formData.get('name'),
  })

  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? 'Invalid input.' }
  }

  const existing = await prisma.team.findUnique({ where: { code: validated.data.code } })
  if (existing) {
    return { error: 'A team with this code already exists.' }
  }

  const team = await prisma.team.create({ data: validated.data })

  await logAudit({
    userId: user.id,
    action: 'CREATE',
    entityType: 'Team',
    entityId: team.id,
    after: validated.data,
  })

  revalidatePath('/teams')
  return { success: true }
}

export async function updateTeamAction(_state: TeamFormState, formData: FormData): Promise<TeamFormState> {
  const user = await requireRole('ADMIN', 'MANAGER')

  const validated = updateTeamSchema.safeParse({
    id: formData.get('id'),
    name: formData.get('name'),
  })

  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? 'Invalid input.' }
  }

  const { id, name } = validated.data
  const before = await prisma.team.findUniqueOrThrow({ where: { id } })
  const team = await prisma.team.update({ where: { id }, data: { name } })

  await logAudit({
    userId: user.id,
    action: 'UPDATE',
    entityType: 'Team',
    entityId: team.id,
    before: { name: before.name },
    after: { name },
  })

  revalidatePath('/teams')
  return { success: true }
}

export async function toggleTeamActiveAction(formData: FormData) {
  const user = await requireRole('ADMIN', 'MANAGER')
  const id = String(formData.get('id'))

  const before = await prisma.team.findUniqueOrThrow({ where: { id } })
  const team = await prisma.team.update({
    where: { id },
    data: { isActive: !before.isActive },
  })

  await logAudit({
    userId: user.id,
    action: team.isActive ? 'ACTIVATE' : 'DEACTIVATE',
    entityType: 'Team',
    entityId: team.id,
    before: { isActive: before.isActive },
    after: { isActive: team.isActive },
  })

  revalidatePath('/teams')
}
