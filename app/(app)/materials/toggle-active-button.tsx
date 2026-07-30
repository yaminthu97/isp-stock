'use client'

import { Button } from '@/components/ui/button'
import { toggleMaterialActiveAction } from '@/lib/actions/materials'

export function ToggleActiveButton({ id, isActive }: { id: string; isActive: boolean }) {
  return (
    <form action={toggleMaterialActiveAction}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="sm">
        {isActive ? 'Deactivate' : 'Activate'}
      </Button>
    </form>
  )
}
