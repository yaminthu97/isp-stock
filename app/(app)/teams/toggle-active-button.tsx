'use client'

import { Button } from '@/components/ui/button'
import { toggleTeamActiveAction } from '@/lib/actions/teams'

export function ToggleActiveButton({ id, isActive }: { id: string; isActive: boolean }) {
  return (
    <form action={toggleTeamActiveAction}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="sm">
        {isActive ? 'Deactivate' : 'Activate'}
      </Button>
    </form>
  )
}
