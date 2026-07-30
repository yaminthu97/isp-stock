import * as z from 'zod'

export const createServicePlanSchema = z.object({
  label: z.string().min(1, { error: 'Label is required.' }),
  mbps: z.coerce.number().int().positive({ error: 'Enter the plan speed in Mbps.' }),
  amount: z.coerce.number().int().nonnegative({ error: 'Enter the price in MMK.' }),
})

export const updateServicePlanSchema = z.object({
  id: z.string().min(1),
  mbps: z.coerce.number().int().positive({ error: 'Enter the plan speed in Mbps.' }),
  amount: z.coerce.number().int().nonnegative({ error: 'Enter the price in MMK.' }),
})
