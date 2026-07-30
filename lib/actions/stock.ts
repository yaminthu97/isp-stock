'use server'

import { revalidatePath } from 'next/cache'
import { requireUser } from '@/lib/dal'
import { stockTransactionSchema } from '@/schemas/stock'
import { recordStockTransaction, InsufficientStockError } from '@/lib/services/stock'
import type { Role } from '@/generated/prisma/enums'

export type StockTransactionFormState = { error?: string; success?: boolean } | undefined

// Who may post each transaction type. RECEIVE/TRANSFER/ADJUSTMENT are
// company-wide decisions (Admin/Manager only, per PROJECT-SPEC.md);
// Team Leaders may only move their own team's stock (RETURN/LOST/
// DAMAGED/FOUND), enforced below by comparing against user.teamId.
const ALLOWED_ROLES: Record<string, Role[]> = {
  RECEIVE: ['ADMIN', 'MANAGER'],
  TRANSFER: ['ADMIN', 'MANAGER'],
  RETURN: ['ADMIN', 'MANAGER', 'TEAM_LEADER'],
  ADJUSTMENT: ['ADMIN', 'MANAGER'],
  LOST: ['ADMIN', 'MANAGER', 'TEAM_LEADER'],
  DAMAGED: ['ADMIN', 'MANAGER', 'TEAM_LEADER'],
  FOUND: ['ADMIN', 'MANAGER', 'TEAM_LEADER'],
}

export async function createStockTransactionAction(
  _state: StockTransactionFormState,
  formData: FormData
): Promise<StockTransactionFormState> {
  const user = await requireUser()

  const type = String(formData.get('type'))
  const allowedRoles = ALLOWED_ROLES[type]
  if (!allowedRoles?.includes(user.role)) {
    return { error: 'You are not authorized to record this type of transaction.' }
  }

  const validated = stockTransactionSchema.safeParse({
    type,
    materialId: formData.get('materialId'),
    quantity: formData.get('quantity'),
    delta: formData.get('delta'),
    fromTeamId: formData.get('fromTeamId'),
    toTeamId: formData.get('toTeamId'),
    teamId: formData.get('teamId'),
    note: formData.get('note') || undefined,
  })

  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? 'Invalid input.' }
  }

  const input = validated.data

  // Team Leaders are scoped to their own team: never Company, never another team.
  if (user.role === 'TEAM_LEADER') {
    const scopedTeamId = input.type === 'RETURN' ? input.fromTeamId : 'teamId' in input ? input.teamId : undefined
    if (scopedTeamId !== user.teamId) {
      return { error: 'You can only record stock movements for your own team.' }
    }
  }

  if (input.type === 'TRANSFER' && input.fromTeamId === input.toTeamId) {
    return { error: 'Choose two different locations to transfer between.' }
  }

  try {
    await recordStockTransaction(input, user.id)
  } catch (error) {
    if (error instanceof InsufficientStockError) {
      return { error: error.message }
    }
    throw error
  }

  revalidatePath('/stock')
  return { success: true }
}
