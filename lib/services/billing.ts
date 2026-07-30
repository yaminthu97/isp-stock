import 'server-only'
import ExcelJS from 'exceljs'
import { prisma } from '@/lib/prisma'
import { saveGeneratedFile } from '@/lib/storage'
import { logAudit } from '@/lib/audit'
import type { Prisma } from '@/generated/prisma/client'

export class NoJobsToBillError extends Error {}

export type BillingColumn = { header: string; field: string }

// Sensible defaults matching the fields real ISP billing templates ask
// for. Admins can override the set/order/labels via the "billingExportColumns"
// Setting (JSON array of {header, field}) without a code change — per
// PROJECT-SPEC.md §8, the column layout should be configurable, not hardcoded.
export const DEFAULT_BILLING_COLUMNS: BillingColumn[] = [
  { header: 'Work Order No', field: 'workOrderNumber' },
  { header: 'Customer Name', field: 'customerName' },
  { header: 'Phone', field: 'phone' },
  { header: 'Address', field: 'address' },
  { header: 'Township', field: 'township' },
  { header: 'Package', field: 'package' },
  { header: 'Installation Type', field: 'installationType' },
  { header: 'Team', field: 'teamCode' },
  { header: 'Activation Date', field: 'activationDate' },
  { header: 'Amount (MMK)', field: 'amount' },
]

export const BILLING_COLUMNS_SETTING_KEY = 'billingExportColumns'
export const BILLING_EXPORTABLE_FIELDS = [
  'workOrderNumber',
  'customerName',
  'phone',
  'address',
  'township',
  'package',
  'installationType',
  'teamCode',
  'activationDate',
  'amount',
] as const

export async function getBillingColumns(): Promise<BillingColumn[]> {
  const setting = await prisma.setting.findUnique({ where: { key: BILLING_COLUMNS_SETTING_KEY } })
  if (!setting) return DEFAULT_BILLING_COLUMNS
  try {
    const parsed = JSON.parse(setting.value)
    if (Array.isArray(parsed) && parsed.every((c) => typeof c?.header === 'string' && typeof c?.field === 'string')) {
      return parsed as BillingColumn[]
    }
  } catch {
    // fall through to defaults
  }
  return DEFAULT_BILLING_COLUMNS
}

type ExportableJob = Prisma.JobGetPayload<{ include: { assignedTeam: true } }>

function fieldValue(job: ExportableJob, field: string): string | number {
  switch (field) {
    case 'workOrderNumber':
      return job.workOrderNumber
    case 'customerName':
      return job.customerName
    case 'phone':
      return job.phone ?? ''
    case 'address':
      return job.address ?? ''
    case 'township':
      return job.township ?? ''
    case 'package':
      return job.package ?? ''
    case 'installationType':
      return job.installationType?.replaceAll('_', ' ') ?? ''
    case 'teamCode':
      return job.assignedTeam?.code ?? ''
    case 'activationDate':
      return job.activationDate ? job.activationDate.toISOString().slice(0, 10) : ''
    case 'amount':
      return job.amount ?? 0
    default:
      return ''
  }
}

// Collects every COMPLETED job with an activation date in range that isn't
// already in a prior BillingBatch, records one BillingBatch + one
// BillingBatchJob per job (amount frozen at generation time), and writes an
// .xlsx export using the configured column layout. Recording the export
// doesn't imply payment — BillingBatch.generatedAt is the "File Date";
// BillingBatchJob.paymentReceivedDate stays null until reconciled separately
// (out of MVP scope per PROJECT-SPEC.md §15).
export async function generateBillingExport(periodStart: Date, periodEnd: Date, performedByUserId: string) {
  const jobs = await prisma.job.findMany({
    where: {
      status: 'COMPLETED',
      activationDate: { gte: periodStart, lte: periodEnd },
      billingBatchJobs: { none: {} },
    },
    include: { assignedTeam: true },
    orderBy: { activationDate: 'asc' },
  })

  if (jobs.length === 0) {
    throw new NoJobsToBillError('No completed, unbilled jobs found with an activation date in that range.')
  }

  const columns = await getBillingColumns()

  const batch = await prisma.$transaction(async (tx) => {
    const created = await tx.billingBatch.create({
      data: { periodStart, periodEnd, generatedByUserId: performedByUserId },
    })
    for (const job of jobs) {
      await tx.billingBatchJob.create({ data: { billingBatchId: created.id, jobId: job.id, amount: job.amount ?? 0 } })
    }
    return created
  })

  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Billing')
  sheet.columns = columns.map((c) => ({ header: c.header, key: c.field, width: 20 }))
  for (const job of jobs) {
    const row: Record<string, unknown> = {}
    for (const c of columns) row[c.field] = fieldValue(job, c.field)
    sheet.addRow(row)
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer()
  const { fileUrl } = await saveGeneratedFile(Buffer.from(arrayBuffer), 'xlsx', 'billing-exports')

  const updated = await prisma.billingBatch.update({ where: { id: batch.id }, data: { exportFileUrl: fileUrl } })

  await logAudit({
    userId: performedByUserId,
    action: 'GENERATE',
    entityType: 'BillingBatch',
    entityId: updated.id,
    after: { periodStart, periodEnd, jobCount: jobs.length },
  })

  return { batch: updated, jobCount: jobs.length }
}
