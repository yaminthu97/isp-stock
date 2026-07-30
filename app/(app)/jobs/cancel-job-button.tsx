'use client'

import { Button } from '@/components/ui/button'
import { cancelJobAction } from '@/lib/actions/jobs'

export function CancelJobButton({ id }: { id: string }) {
  return (
    <form action={cancelJobAction}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="sm">
        Cancel
      </Button>
    </form>
  )
}
