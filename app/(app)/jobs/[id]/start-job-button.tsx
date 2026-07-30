'use client'

import { Button } from '@/components/ui/button'
import { startJobAction } from '@/lib/actions/jobs'

export function StartJobButton({ id }: { id: string }) {
  return (
    <form action={startJobAction} className="pt-2">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="outline" size="sm">
        Mark as started
      </Button>
    </form>
  )
}
