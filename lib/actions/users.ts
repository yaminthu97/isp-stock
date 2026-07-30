'use server'

import bcrypt from 'bcryptjs'
import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/dal'
import { createUserSchema } from '@/schemas/user'
import { logAudit } from '@/lib/audit'

export type CreateUserState = { error?: string } | undefined

export async function createUserAction(_state: CreateUserState, formData: FormData): Promise<CreateUserState> {
  const admin = await requireRole('ADMIN')

  const validated = createUserSchema.safeParse({
    name: formData.get('name'),
    email: formData.get('email'),
    password: formData.get('password'),
    role: formData.get('role'),
    teamId: formData.get('teamId') || undefined,
  })

  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? 'Invalid input.' }
  }

  const { name, email, password, role, teamId } = validated.data

  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    return { error: 'A user with this email already exists.' }
  }

  const passwordHash = await bcrypt.hash(password, 10)

  const user = await prisma.user.create({
    data: { name, email, passwordHash, role, teamId: teamId || null },
  })

  await logAudit({
    userId: admin.id,
    action: 'CREATE',
    entityType: 'User',
    entityId: user.id,
    after: { name, email, role, teamId },
  })

  revalidatePath('/settings')
}
