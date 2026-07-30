import type { Role } from '@/generated/prisma/enums'

declare module 'next-auth' {
  interface User {
    role: Role
    teamId: string | null
  }

  // Credentials-only auth: name/email are always present, unlike the
  // OAuth-oriented DefaultSession['user'] which treats them as nullable.
  interface Session {
    user: {
      id: string
      name: string
      email: string
      role: Role
      teamId: string | null
    }
  }
}

declare module '@auth/core/jwt' {
  interface JWT {
    role: Role
    teamId: string | null
  }
}
