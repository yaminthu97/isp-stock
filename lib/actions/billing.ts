'use server'

import { revalidatePath } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { requireRole } from '@/lib/dal'
import { logAudit } from '@/lib/audit'
import { generateBillingExport, NoJobsToBillError, BILLING_COLUMNS_SETTING_KEY, BILLING_EXPORTABLE_FIELDS } from '@/lib/services/billing'
import { generateBillingBatchSchema } from '@/schemas/billing'

export type BillingFormState = { error?: string; success?: boolean; jobCount?: number } | undefined

export async function generateBillingBatchAction(_state: BillingFormState, formData: FormData): Promise<BillingFormState> {
  const user = await requireRole('ADMIN', 'MANAGER')

  const validated = generateBillingBatchSchema.safeParse({
    periodStart: formData.get('periodStart'),
    periodEnd: formData.get('periodEnd'),
  })
  if (!validated.success) {
    return { error: validated.error.issues[0]?.message ?? 'Invalid input.' }
  }
  const { periodStart, periodEnd } = validated.data

  try {
    const { jobCount } = await generateBillingExport(new Date(periodStart), new Date(periodEnd), user.id)
    revalidatePath('/billing')
    return { success: true, jobCount }
  } catch (error) {
    if (error instanceof NoJobsToBillError) return { error: error.message }
    throw error
  }
}

export type SettingsFormState = { error?: string; success?: boolean } | undefined

// Column layout is a raw JSON array of {header, field} — kept simple
// (no drag-and-drop builder) since only Admins touch it, rarely. Valid
// field keys are BILLING_EXPORTABLE_FIELDS.
export async function updateBillingColumnsAction(_state: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  const user = await requireRole('ADMIN')

  const raw = String(formData.get('columns') ?? '')
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { error: 'Not valid JSON.' }
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return { error: 'Provide a non-empty JSON array of {header, field} objects.' }
  }
  for (const entry of parsed) {
    if (typeof entry?.header !== 'string' || typeof entry?.field !== 'string') {
      return { error: 'Each entry needs a string "header" and "field".' }
    }
    if (!BILLING_EXPORTABLE_FIELDS.includes(entry.field)) {
      return { error: `Unknown field "${entry.field}". Valid fields: ${BILLING_EXPORTABLE_FIELDS.join(', ')}.` }
    }
  }

  await prisma.setting.upsert({
    where: { key: BILLING_COLUMNS_SETTING_KEY },
    update: { value: raw },
    create: { key: BILLING_COLUMNS_SETTING_KEY, value: raw },
  })

  await logAudit({
    userId: user.id,
    action: 'UPDATE',
    entityType: 'Setting',
    entityId: BILLING_COLUMNS_SETTING_KEY,
    after: { value: raw },
  })

  revalidatePath('/settings')
  revalidatePath('/billing')
  return { success: true }
}
