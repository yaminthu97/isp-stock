'use client'

import { Button } from '@/components/ui/button'
import { toggleServicePlanActiveAction } from '@/lib/actions/service-plans'

export function ToggleActiveButton({ id, isActive }: { id: string; isActive: boolean }) {
  return (
    <form action={toggleServicePlanActiveAction}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="sm">
        {isActive ? 'Deactivate' : 'Activate'}
      </Button>
    </form>
  )
}
