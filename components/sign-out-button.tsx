'use client'

import { Button } from '@/components/ui/button'
import { signOutAction } from '@/lib/actions/auth'

export function SignOutButton() {
  return (
    <form action={signOutAction}>
      <Button variant="outline" size="sm" className="w-full" type="submit">
        Sign out
      </Button>
    </form>
  )
}
