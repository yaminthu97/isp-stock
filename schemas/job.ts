import * as z from 'zod'

export const createJobSchema = z.object({
  workOrderNumber: z.string().min(1, { error: 'Work order number is required.' }),
  customerName: z.string().min(1, { error: 'Customer name is required.' }),
  phone: z.string().optional(),
  address: z.string().optional(),
  township: z.string().optional(),
  servicePlanId: z.string().optional(),
  package: z.string().optional(),
  amount: z.coerce.number().int().nonnegative().optional(),
  installationType: z.enum(['NEW', 'RELOCATION_LV2', 'RENEW']).default('NEW'),
  appointmentDate: z.string().optional(),
  notes: z.string().optional(),
  teamId: z.string().optional(),
  assignedInstallerId: z.string().optional(),
})

export const assignJobSchema = z.object({
  id: z.string().min(1),
  teamId: z.string().min(1, { error: 'Select a team.' }),
  assignedInstallerId: z.string().optional(),
})

export type CreateJobInput = z.infer<typeof createJobSchema>
export type AssignJobInput = z.infer<typeof assignJobSchema>
