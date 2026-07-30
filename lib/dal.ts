import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import type { Role } from '@/generated/prisma/enums'

export const getCurrentUser = cache(async () => {
  const session = await auth()
  return session?.user ?? null
})

export async function requireUser() {
  const user = await getCurrentUser()
  if (!user) {
    redirect('/login')
  }
  return user
}

export async function requireRole(...allowed: Role[]) {
  const user = await requireUser()
  if (!allowed.includes(user.role)) {
    redirect('/dashboard')
  }
  return user
}
