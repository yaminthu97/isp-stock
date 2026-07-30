'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldGroup, FieldLabel, FieldError } from '@/components/ui/field'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog'
import { createComplaintAction } from '@/lib/actions/complaints'

export function NewComplaintDialog({ trigger }: { trigger: React.ReactElement }) {
  const [open, setOpen] = useState(false)
  const [state, formAction, pending] = useActionState(createComplaintAction, undefined)

  // Close the dialog in response to a successful submission. Done during
  // render (not an effect) per React's "adjust state based on a state
  // change" pattern — https://react.dev/learn/you-might-not-need-an-effect
  const [prevState, setPrevState] = useState(state)
  if (state !== prevState) {
    setPrevState(state)
    if (state?.success) setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New Complaint</DialogTitle>
          <DialogDescription>Log a repair visit against an already-completed installation.</DialogDescription>
        </DialogHeader>
        <form action={formAction}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="workOrderNumber">Work Order Number</FieldLabel>
              <Input id="workOrderNumber" name="workOrderNumber" placeholder="e.g. WO-1234" required />
            </Field>
            <Field>
              <FieldLabel htmlFor="reportedDate">Reported Date</FieldLabel>
              <Input id="reportedDate" name="reportedDate" type="date" />
            </Field>
            <Field>
              <FieldLabel htmlFor="description">Description</FieldLabel>
              <textarea
                id="description"
                name="description"
                rows={3}
                required
                className="border-input flex w-full rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
              />
            </Field>
            {state?.error && <FieldError>{state.error}</FieldError>}
            <Button type="submit" disabled={pending}>
              {pending ? 'Logging…' : 'Log Complaint'}
            </Button>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
