import * as z from 'zod'

export const createMaterialSchema = z.object({
  code: z
    .string()
    .min(1, { error: 'Code is required.' })
    .regex(/^[A-Za-z0-9_-]+$/, { error: 'Use letters, numbers, - or _ only.' }),
  name: z.string().min(1, { error: 'Name is required.' }),
  trackingType: z.enum(['SERIAL', 'QUANTITY'], { error: 'Select a tracking type.' }),
  unit: z.string().min(1, { error: 'Unit is required.' }),
})

export const updateMaterialSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1, { error: 'Name is required.' }),
  trackingType: z.enum(['SERIAL', 'QUANTITY'], { error: 'Select a tracking type.' }),
  unit: z.string().min(1, { error: 'Unit is required.' }),
})
