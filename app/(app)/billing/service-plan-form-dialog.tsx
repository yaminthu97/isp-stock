'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldGroup, FieldLabel, FieldError } from '@/components/ui/field'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from '@/components/ui/dialog'
import { createServicePlanAction, updateServicePlanAction } from '@/lib/actions/service-plans'

type ServicePlan = { id: string; label: string; mbps: number; amount: number }

export function ServicePlanFormDialog({ plan, trigger }: { plan?: ServicePlan; trigger: React.ReactElement }) {
  const [open, setOpen] = useState(false)
  const action = plan ? updateServicePlanAction : createServicePlanAction
  const [state, formAction, pending] = useActionState(action, undefined)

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
          <DialogTitle>{plan ? `Edit ${plan.label}` : 'New Service Plan'}</DialogTitle>
          <DialogDescription>
            {plan ? 'The label is immutable once created — jobs reference it by name.' : 'The label cannot be changed after creation.'}
          </DialogDescription>
        </DialogHeader>
        <form action={formAction}>
          <FieldGroup>
            {plan && <input type="hidden" name="id" value={plan.id} />}
            <Field>
              <FieldLabel htmlFor="label">Label</FieldLabel>
              <Input id="label" name="label" defaultValue={plan?.label} disabled={!!plan} placeholder="e.g. 25 Mbps" required />
            </Field>
            <Field>
              <FieldLabel htmlFor="mbps">Speed (Mbps)</FieldLabel>
              <Input id="mbps" name="mbps" type="number" min={1} step={1} defaultValue={plan?.mbps} required />
            </Field>
            <Field>
              <FieldLabel htmlFor="amount">Price (MMK)</FieldLabel>
              <Input id="amount" name="amount" type="number" min={0} step={1} defaultValue={plan?.amount} required />
            </Field>
            {state?.error && <FieldError>{state.error}</FieldError>}
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : plan ? 'Save changes' : 'Create plan'}
            </Button>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
