import * as z from 'zod'

export const createTeamSchema = z.object({
  code: z
    .string()
    .min(1, { error: 'Code is required.' })
    .regex(/^[A-Za-z0-9_-]+$/, { error: 'Use letters, numbers, - or _ only.' }),
  name: z.string().min(1, { error: 'Name is required.' }),
})

export const updateTeamSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1, { error: 'Name is required.' }),
})
