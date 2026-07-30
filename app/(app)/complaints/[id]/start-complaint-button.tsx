'use client'

import { Button } from '@/components/ui/button'
import { startComplaintAction } from '@/lib/actions/complaints'

export function StartComplaintButton({ id }: { id: string }) {
  return (
    <form action={startComplaintAction}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="outline" size="sm">
        Mark as started
      </Button>
    </form>
  )
}
