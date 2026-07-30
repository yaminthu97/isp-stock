import * as z from 'zod'

export const createUserSchema = z.object({
  name: z.string().min(2, { error: 'Name must be at least 2 characters.' }),
  email: z.email({ error: 'Enter a valid email address.' }),
  password: z.string().min(8, { error: 'Password must be at least 8 characters.' }),
  role: z.enum(['ADMIN', 'MANAGER', 'TEAM_LEADER', 'VIEWER'], { error: 'Select a role.' }),
  teamId: z.string().optional(),
})
