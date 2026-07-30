import 'server-only'
import { prisma } from '@/lib/prisma'
import { logAudit } from '@/lib/audit'
import type { Prisma } from '@/generated/prisma/client'
import type { LocationType } from '@/generated/prisma/enums'

export class InsufficientStockError extends Error {
  constructor(materialId: string, teamId: string | null) {
    super(`Not enough stock of material ${materialId} at ${teamId ?? 'Company'} to complete this movement.`)
    this.name = 'InsufficientStockError'
  }
}

export type RecordTransactionInput =
  | { type: 'RECEIVE'; materialId: string; quantity: number; note?: string }
  | { type: 'TRANSFER'; materialId: string; fromTeamId: string | null; toTeamId: string | null; quantity: number; note?: string }
  | { type: 'RETURN'; materialId: string; fromTeamId: string; quantity: number; note?: string }
  | { type: 'ADJUSTMENT'; materialId: string; teamId: string | null; delta: number; note: string }
  | { type: 'LOST' | 'DAMAGED'; materialId: string; teamId: string | null; quantity: number; note?: string }
  | { type: 'FOUND'; materialId: string; teamId: string | null; quantity: number; note?: string }
  | { type: 'INSTALL'; materialId: string; teamId: string; jobId: string; quantity: number; note?: string }
  | { type: 'COMPLAINT_USE'; materialId: string; teamId: string; complaintId: string; quantity: number; note?: string }

function locationKeyFor(teamId: string | null) {
  return teamId ?? 'COMPANY'
}

function locationTypeFor(teamId: string | null): LocationType {
  return teamId ? 'TEAM' : 'COMPANY'
}

// Applies a signed quantity change to one location's balance, inside the
// caller's transaction. Increments are always safe (upsert); decrements use
// a conditional UPDATE (quantity >= amount) so two concurrent requests can
// never race a balance below zero — the loser sees InsufficientStockError
// and the whole StockTransaction rolls back with it.
async function applyBalanceDelta(
  tx: Prisma.TransactionClient,
  materialId: string,
  teamId: string | null,
  delta: number
) {
  const locationKey = locationKeyFor(teamId)
  const locationType = locationTypeFor(teamId)

  if (delta === 0) return

  if (delta > 0) {
    await tx.stockBalance.upsert({
      where: { materialId_locationKey: { materialId, locationKey } },
      update: { quantity: { increment: delta } },
      create: { materialId, locationType, teamId, locationKey, quantity: delta },
    })
    return
  }

  const amount = -delta
  const result = await tx.stockBalance.updateMany({
    where: { materialId, locationKey, quantity: { gte: amount } },
    data: { quantity: { decrement: amount } },
  })
  if (result.count !== 1) {
    throw new InsufficientStockError(materialId, teamId)
  }
}

// Runs the ledger write against a caller-supplied transaction client when
// given one (so it can participate in a larger atomic operation, e.g.
// creating a Job and installing several materials in one all-or-nothing
// unit), or opens its own transaction when called standalone.
export async function recordStockTransaction(
  input: RecordTransactionInput,
  performedByUserId: string,
  existingTx?: Prisma.TransactionClient
) {
  if (existingTx) return recordStockTransactionInner(existingTx, input, performedByUserId)
  return prisma.$transaction((tx) => recordStockTransactionInner(tx, input, performedByUserId))
}

async function recordStockTransactionInner(
  tx: Prisma.TransactionClient,
  input: RecordTransactionInput,
  performedByUserId: string
) {
  let fromTeamId: string | null
  let toTeamId: string | null
  let fromLocationType: LocationType
  let toLocationType: LocationType
  let quantity: number
  const jobId = input.type === 'INSTALL' ? input.jobId : null
  const complaintId = input.type === 'COMPLAINT_USE' ? input.complaintId : null

  switch (input.type) {
    case 'RECEIVE':
      quantity = input.quantity
      fromTeamId = null
      toTeamId = null
      fromLocationType = 'COMPANY'
      toLocationType = 'COMPANY'
      await applyBalanceDelta(tx, input.materialId, null, quantity)
      break

    case 'TRANSFER':
      quantity = input.quantity
      fromTeamId = input.fromTeamId
      toTeamId = input.toTeamId
      fromLocationType = locationTypeFor(fromTeamId)
      toLocationType = locationTypeFor(toTeamId)
      await applyBalanceDelta(tx, input.materialId, fromTeamId, -quantity)
      await applyBalanceDelta(tx, input.materialId, toTeamId, quantity)
      break

    case 'RETURN':
      quantity = input.quantity
      fromTeamId = input.fromTeamId
      toTeamId = null
      fromLocationType = 'TEAM'
      toLocationType = 'COMPANY'
      await applyBalanceDelta(tx, input.materialId, fromTeamId, -quantity)
      await applyBalanceDelta(tx, input.materialId, null, quantity)
      break

    // Signed correction: quantity is stored signed for this type only,
    // applied to a single location.
    case 'ADJUSTMENT':
      quantity = input.delta
      fromTeamId = input.teamId
      toTeamId = input.teamId
      fromLocationType = toLocationType = locationTypeFor(input.teamId)
      await applyBalanceDelta(tx, input.materialId, input.teamId, input.delta)
      break

    case 'LOST':
    case 'DAMAGED':
      quantity = input.quantity
      fromTeamId = input.teamId
      toTeamId = null
      fromLocationType = locationTypeFor(input.teamId)
      toLocationType = 'WRITEOFF'
      await applyBalanceDelta(tx, input.materialId, input.teamId, -quantity)
      break

    case 'FOUND':
      quantity = input.quantity
      fromTeamId = null
      toTeamId = input.teamId
      fromLocationType = 'WRITEOFF'
      toLocationType = locationTypeFor(input.teamId)
      await applyBalanceDelta(tx, input.materialId, input.teamId, quantity)
      break

    case 'INSTALL':
      quantity = input.quantity
      fromTeamId = input.teamId
      toTeamId = null
      fromLocationType = 'TEAM'
      toLocationType = 'JOB'
      await applyBalanceDelta(tx, input.materialId, input.teamId, -quantity)
      break

    case 'COMPLAINT_USE':
      quantity = input.quantity
      fromTeamId = input.teamId
      toTeamId = null
      fromLocationType = 'TEAM'
      toLocationType = 'COMPLAINT'
      await applyBalanceDelta(tx, input.materialId, input.teamId, -quantity)
      break
  }

  const transaction = await tx.stockTransaction.create({
    data: {
      type: input.type,
      materialId: input.materialId,
      quantity,
      fromLocationType,
      fromTeamId,
      toLocationType,
      toTeamId,
      jobId,
      complaintId,
      performedByUserId,
      note: input.note,
    },
  })

  await logAudit(
    {
      userId: performedByUserId,
      action: input.type,
      entityType: 'StockTransaction',
      entityId: transaction.id,
      after: input,
    },
    tx
  )

  return transaction
}
