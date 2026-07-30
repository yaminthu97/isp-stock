'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldGroup, FieldLabel, FieldError } from '@/components/ui/field'
import { generateBillingBatchAction } from '@/lib/actions/billing'

export function GenerateBatchForm() {
  const [state, formAction, pending] = useActionState(generateBillingBatchAction, undefined)

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <FieldGroup className="flex-row gap-3">
          <Field>
            <FieldLabel htmlFor="periodStart">Period Start</FieldLabel>
            <Input id="periodStart" name="periodStart" type="date" required />
          </Field>
          <Field>
            <FieldLabel htmlFor="periodEnd">Period End</FieldLabel>
            <Input id="periodEnd" name="periodEnd" type="date" required />
          </Field>
        </FieldGroup>
        <Button type="submit" disabled={pending}>
          {pending ? 'Generating…' : 'Generate Export'}
        </Button>
      </div>
      {state?.error && <FieldError>{state.error}</FieldError>}
      {state?.success && (
        <p className="text-sm text-muted-foreground">
          Export generated with {state.jobCount} job{state.jobCount === 1 ? '' : 's'} — see the list below.
        </p>
      )}
    </form>
  )
}
