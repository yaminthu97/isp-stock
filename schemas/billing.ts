import * as z from 'zod'

export const generateBillingBatchSchema = z
  .object({
    periodStart: z.string().min(1, { error: 'Choose a start date.' }),
    periodEnd: z.string().min(1, { error: 'Choose an end date.' }),
  })
  .refine((data) => new Date(data.periodStart) <= new Date(data.periodEnd), {
    error: 'Start date must be on or before the end date.',
    path: ['periodEnd'],
  })

export type GenerateBillingBatchInput = z.infer<typeof generateBillingBatchSchema>
