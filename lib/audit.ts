import 'server-only'
import { prisma } from '@/lib/prisma'
import type { Prisma } from '@/generated/prisma/client'

export async function logAudit(
  entry: {
    userId?: string
    action: string
    entityType: string
    entityId: string
    before?: unknown
    after?: unknown
  },
  client: Prisma.TransactionClient | typeof prisma = prisma
) {
  await client.auditLog.create({
    data: {
      userId: entry.userId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      before: entry.before !== undefined ? JSON.stringify(entry.before) : undefined,
      after: entry.after !== undefined ? JSON.stringify(entry.after) : undefined,
    },
  })
}
