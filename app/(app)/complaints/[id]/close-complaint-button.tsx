'use client'

import { Button } from '@/components/ui/button'
import { closeComplaintAction } from '@/lib/actions/complaints'

export function CloseComplaintButton({ id }: { id: string }) {
  return (
    <form action={closeComplaintAction}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="outline" size="sm">
        Close
      </Button>
    </form>
  )
}
