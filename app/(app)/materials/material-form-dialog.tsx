'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldGroup, FieldLabel, FieldError } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from '@/components/ui/dialog'
import { createMaterialAction, updateMaterialAction } from '@/lib/actions/materials'

type Material = {
  id: string
  code: string
  name: string
  trackingType: 'SERIAL' | 'QUANTITY'
  unit: string
}

export function MaterialFormDialog({ material, trigger }: { material?: Material; trigger: React.ReactElement }) {
  const [open, setOpen] = useState(false)
  const action = material ? updateMaterialAction : createMaterialAction
  const [state, formAction, pending] = useActionState(action, undefined)

  // Close the dialog in response to a successful submission. Done during
  // render (not an effect) per React's "adjust state based on a state
  // change" pattern — https://react.dev/learn/you-might-not-need-an-effect
  const [prevState, setPrevState] = useState(state)
  if (state !== prevState) {
    setPrevState(state)
    if (state?.success) {
      setOpen(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{material ? `Edit ${material.code}` : 'New Material'}</DialogTitle>
          <DialogDescription>
            {material
              ? 'Codes are immutable once created — they are referenced by every stock transaction.'
              : 'Codes cannot be changed after creation.'}
          </DialogDescription>
        </DialogHeader>
        <form action={formAction}>
          <FieldGroup>
            {material && <input type="hidden" name="id" value={material.id} />}
            <Field>
              <FieldLabel htmlFor="code">Code</FieldLabel>
              <Input id="code" name="code" defaultValue={material?.code} disabled={!!material} required />
            </Field>
            <Field>
              <FieldLabel htmlFor="name">Name</FieldLabel>
              <Input id="name" name="name" defaultValue={material?.name} required />
            </Field>
            <Field>
              <FieldLabel htmlFor="trackingType">Tracking Type</FieldLabel>
              <Select name="trackingType" defaultValue={material?.trackingType ?? 'QUANTITY'}>
                <SelectTrigger id="trackingType" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="QUANTITY">Quantity</SelectItem>
                  <SelectItem value="SERIAL">Serial</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="unit">Unit</FieldLabel>
              <Input id="unit" name="unit" defaultValue={material?.unit ?? 'pcs'} required />
            </Field>
            {state?.error && <FieldError>{state.error}</FieldError>}
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : material ? 'Save changes' : 'Create material'}
            </Button>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
