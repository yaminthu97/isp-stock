import * as z from 'zod'

export const confirmWorkOrderSchema = z.object({
  sourceDocumentId: z.string().min(1),
  customerName: z.string().min(1, { error: 'Customer name is required.' }),
  phone: z.string().optional(),
  address: z.string().optional(),
  township: z.string().optional(),
  // package/amount are no longer manually entered — they're copied from the
  // selected ServicePlan at confirm time (see confirmWorkOrderAction).
  servicePlanId: z.string().optional(),
  workOrderNumber: z.string().min(1, { error: 'Work order number is required.' }),
  activationDate: z.string().optional(),
  teamId: z.string().min(1, { error: 'Select the installing team.' }),
  installationType: z.enum(['NEW', 'RELOCATION_LV2', 'RENEW']).default('NEW'),
  notes: z.string().optional(),
})

export type ConfirmWorkOrderInput = z.infer<typeof confirmWorkOrderSchema>
