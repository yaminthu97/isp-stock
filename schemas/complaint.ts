import * as z from 'zod'

export const createComplaintSchema = z.object({
  workOrderNumber: z.string().min(1, { error: 'Enter the work order number being complained about.' }),
  description: z.string().min(1, { error: 'Describe the issue.' }),
  reportedDate: z.string().optional(),
})

export type CreateComplaintInput = z.infer<typeof createComplaintSchema>
