import 'server-only'
import { prisma } from '@/lib/prisma'
import { logAudit } from '@/lib/audit'
import type { Prisma } from '@/generated/prisma/client'
import type { LocationType, SerialStatus } from '@/generated/prisma/enums'

export class InvalidSerialTransitionError extends Error {}
export class DuplicateSerialError extends Error {}

// The paper installation form is where most serials are first written down
// — they are not pre-registered via Register Serials beforehand. This
// registers a brand-new serial and installs it in one step: a RECEIVE
// transaction (so its history still starts the same way every other
// serial's does) immediately followed by an INSTALL, both dated now since
// there's no earlier paper trail to reflect. Skips the WITH_TEAM stage
// entirely — unlike moveSerial's INSTALL case, there is no prior transfer
// to validate against.
export async function registerAndInstallSerial(
  input: { materialId: string; serialNumber: string; brand?: string; jobId: string; teamId: string; note?: string; complaintId?: string },
  performedByUserId: string,
  existingTx?: Prisma.TransactionClient
) {
  if (existingTx) return registerAndInstallSerialInner(existingTx, input, performedByUserId)
  return prisma.$transaction((tx) => registerAndInstallSerialInner(tx, input, performedByUserId))
}

async function registerAndInstallSerialInner(
  tx: Prisma.TransactionClient,
  input: { materialId: string; serialNumber: string; brand?: string; jobId: string; teamId: string; note?: string; complaintId?: string },
  performedByUserId: string
) {
  const material = await tx.material.findUniqueOrThrow({ where: { id: input.materialId } })
  if (material.trackingType !== 'SERIAL') {
    throw new InvalidSerialTransitionError(`${material.name} is quantity-tracked, not serial-tracked.`)
  }

  const existing = await tx.materialSerial.findUnique({ where: { serialNumber: input.serialNumber } })
  if (existing) {
    throw new DuplicateSerialError(`Serial ${input.serialNumber} is already registered — use the install flow for an existing serial instead.`)
  }

  const serial = await tx.materialSerial.create({
    data: {
      materialId: input.materialId,
      serialNumber: input.serialNumber,
      brand: input.brand,
      status: 'INSTALLED',
      currentTeamId: null,
      currentJobId: input.jobId,
    },
  })

  await tx.stockTransaction.create({
    data: {
      type: 'RECEIVE',
      materialId: input.materialId,
      serialId: serial.id,
      quantity: 1,
      fromLocationType: 'COMPANY',
      toLocationType: 'COMPANY',
      performedByUserId,
      note: 'Registered at installation confirm — not pre-registered via Register Serials.',
    },
  })

  const installTransaction = await tx.stockTransaction.create({
    data: {
      type: input.complaintId ? 'COMPLAINT_USE' : 'INSTALL',
      materialId: input.materialId,
      serialId: serial.id,
      quantity: 1,
      fromLocationType: 'TEAM',
      fromTeamId: input.teamId,
      toLocationType: input.complaintId ? 'COMPLAINT' : 'JOB',
      jobId: input.jobId,
      complaintId: input.complaintId,
      performedByUserId,
      note: input.note,
    },
  })

  await logAudit(
    {
      userId: performedByUserId,
      action: 'REGISTER_AND_INSTALL',
      entityType: 'MaterialSerial',
      entityId: serial.id,
      after: { status: 'INSTALLED', currentJobId: input.jobId },
    },
    tx
  )

  return { serial, installTransaction }
}

export type MoveSerialInput =
  | { type: 'TRANSFER'; serialId: string; toTeamId: string; note?: string }
  | { type: 'RETURN'; serialId: string; note?: string }
  | { type: 'LOST' | 'DAMAGED'; serialId: string; note?: string; complaintId?: string }
  | { type: 'FOUND'; serialId: string; toTeamId: string | null; note?: string }
  | { type: 'INSTALL'; serialId: string; jobId: string; teamId: string; note?: string }
  // A faulty serial's replacement during a repair visit — same validation as
  // INSTALL (must currently be WITH_TEAM at the installing team), but the
  // ledger row is tagged COMPLAINT_USE + complaintId instead of INSTALL, so
  // usage reports can separate repair consumption from new-install consumption.
  | { type: 'COMPLAINT_INSTALL'; serialId: string; jobId: string; teamId: string; complaintId: string; note?: string }

function locationTypeFor(teamId: string | null): LocationType {
  return teamId ? 'TEAM' : 'COMPANY'
}

// Runs against a caller-supplied transaction client when given one (so it
// can participate in a larger atomic operation, e.g. creating a Job and
// installing a serial in one all-or-nothing unit), or opens its own
// transaction when called standalone.
export async function moveSerial(input: MoveSerialInput, performedByUserId: string, existingTx?: Prisma.TransactionClient) {
  if (existingTx) return moveSerialInner(existingTx, input, performedByUserId)
  return prisma.$transaction((tx) => moveSerialInner(tx, input, performedByUserId))
}

async function moveSerialInner(tx: Prisma.TransactionClient, input: MoveSerialInput, performedByUserId: string) {
  const serial = await tx.materialSerial.findUniqueOrThrow({ where: { id: input.serialId } })

  let fromTeamId = serial.currentTeamId
  let fromLocationType = locationTypeFor(fromTeamId)
  let toTeamId: string | null
  let toLocationType: LocationType
  let newStatus: SerialStatus
  let newTeamId: string | null
  let newJobId: string | null = null
  // Defaults to the destination job for INSTALL-type transitions; overridden
  // below for LOST/DAMAGED-from-INSTALLED, where the job being referenced is
  // the one the unit is being *removed* from, not a new one.
  let transactionJobId: string | null = null

  switch (input.type) {
    case 'TRANSFER':
      if (serial.status !== 'IN_STOCK' && serial.status !== 'WITH_TEAM') {
        throw new InvalidSerialTransitionError(`Cannot transfer a serial with status ${serial.status}.`)
      }
      if (input.toTeamId === fromTeamId) {
        throw new InvalidSerialTransitionError('Choose a different destination team.')
      }
      toTeamId = input.toTeamId
      toLocationType = 'TEAM'
      newStatus = 'WITH_TEAM'
      newTeamId = toTeamId
      break

    case 'RETURN':
      if (serial.status !== 'WITH_TEAM') {
        throw new InvalidSerialTransitionError('Only a serial currently with a team can be returned to Company.')
      }
      toTeamId = null
      toLocationType = 'COMPANY'
      newStatus = 'IN_STOCK'
      newTeamId = null
      break

    // Usually a serial in stock/with a team, but also reachable for a
    // faulty unit found on a repair visit — removed from its job and
    // written off instead of transitioning IN_STOCK/WITH_TEAM first.
    case 'LOST':
    case 'DAMAGED':
      if (serial.status === 'INSTALLED') {
        fromLocationType = 'JOB'
        fromTeamId = null
        transactionJobId = serial.currentJobId
      } else if (serial.status !== 'IN_STOCK' && serial.status !== 'WITH_TEAM') {
        throw new InvalidSerialTransitionError(`Cannot mark a serial with status ${serial.status} as ${input.type.toLowerCase()}.`)
      }
      toTeamId = null
      toLocationType = 'WRITEOFF'
      newStatus = input.type
      newTeamId = null
      newJobId = null
      break

    case 'FOUND':
      if (serial.status !== 'LOST' && serial.status !== 'DAMAGED') {
        throw new InvalidSerialTransitionError('Only a lost or damaged serial can be marked found.')
      }
      toTeamId = input.toTeamId
      toLocationType = locationTypeFor(toTeamId)
      newStatus = toTeamId ? 'WITH_TEAM' : 'IN_STOCK'
      newTeamId = toTeamId
      break

    case 'INSTALL':
    case 'COMPLAINT_INSTALL':
      if (serial.status !== 'WITH_TEAM') {
        throw new InvalidSerialTransitionError('Only a serial currently with a team can be installed.')
      }
      if (serial.currentTeamId !== input.teamId) {
        throw new InvalidSerialTransitionError('This serial is not currently with the specified team.')
      }
      toTeamId = null
      toLocationType = input.type === 'COMPLAINT_INSTALL' ? 'COMPLAINT' : 'JOB'
      newStatus = 'INSTALLED'
      newTeamId = null
      newJobId = input.jobId
      transactionJobId = input.jobId
      break
  }

  const transactionType = input.type === 'COMPLAINT_INSTALL' ? 'COMPLAINT_USE' : input.type
  const complaintId = input.type === 'COMPLAINT_INSTALL' ? input.complaintId : (input.type === 'LOST' || input.type === 'DAMAGED') ? input.complaintId ?? null : null

  await tx.materialSerial.update({
    where: { id: serial.id },
    data: { status: newStatus, currentTeamId: newTeamId, currentJobId: newJobId },
  })

  const transaction = await tx.stockTransaction.create({
    data: {
      type: transactionType,
      materialId: serial.materialId,
      serialId: serial.id,
      quantity: 1,
      fromLocationType: input.type === 'FOUND' ? 'WRITEOFF' : fromLocationType,
      fromTeamId: input.type === 'FOUND' ? null : fromTeamId,
      toLocationType,
      toTeamId,
      jobId: transactionJobId,
      complaintId,
      performedByUserId,
      note: input.note,
    },
  })

  await logAudit(
    {
      userId: performedByUserId,
      action: input.type,
      entityType: 'MaterialSerial',
      entityId: serial.id,
      before: { status: serial.status, currentTeamId: serial.currentTeamId },
      after: { status: newStatus, currentTeamId: newTeamId },
    },
    tx
  )

  return transaction
}
