import * as z from 'zod'

// Team selects use the literal string "COMPANY" to represent the company
// location (Base UI Select items can't use an empty string as a value).
const teamField = z
  .string()
  .transform((v) => (v === 'COMPANY' || v === '' ? null : v))

// RETURN's fromTeamId can never be Company — you can't return stock from
// the place it's being returned to. Kept as a plain (non-nullable) string
// so it matches the service layer's stricter RETURN input type.
const requiredTeamField = z
  .string()
  .min(1, { error: 'Select a team.' })
  .refine((v) => v !== 'COMPANY', { error: 'Select a specific team, not Company.' })

const positiveQuantity = z.coerce.number().int().positive({ error: 'Quantity must be greater than zero.' })
const materialId = z.string().min(1, { error: 'Select a material.' })
const note = z.string().optional()

export const stockTransactionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('RECEIVE'), materialId, quantity: positiveQuantity, note }),
  z.object({
    type: z.literal('TRANSFER'),
    materialId,
    fromTeamId: teamField,
    toTeamId: teamField,
    quantity: positiveQuantity,
    note,
  }),
  z.object({ type: z.literal('RETURN'), materialId, fromTeamId: requiredTeamField, quantity: positiveQuantity, note }),
  z.object({
    type: z.literal('ADJUSTMENT'),
    materialId,
    teamId: teamField,
    delta: z.coerce.number().int().refine((v) => v !== 0, { error: 'Enter a non-zero amount.' }),
    note: z.string().min(1, { error: 'A note is required for adjustments.' }),
  }),
  z.object({ type: z.literal('LOST'), materialId, teamId: teamField, quantity: positiveQuantity, note }),
  z.object({ type: z.literal('DAMAGED'), materialId, teamId: teamField, quantity: positiveQuantity, note }),
  z.object({ type: z.literal('FOUND'), materialId, teamId: teamField, quantity: positiveQuantity, note }),
])

export type StockTransactionInput = z.infer<typeof stockTransactionSchema>
