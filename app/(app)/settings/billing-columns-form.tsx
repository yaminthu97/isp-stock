'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FieldGroup, FieldError, FieldDescription } from '@/components/ui/field'
import { updateBillingColumnsAction } from '@/lib/actions/billing'

export function BillingColumnsForm({ value, fields }: { value: string; fields: readonly string[] }) {
  const [state, formAction, pending] = useActionState(updateBillingColumnsAction, undefined)

  return (
    <form action={formAction}>
      <FieldGroup>
        <Field>
          <textarea
            name="columns"
            rows={10}
            defaultValue={value}
            className="border-input flex w-full rounded-md border bg-transparent px-3 py-2 font-mono text-xs shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
          />
          <FieldDescription>
            JSON array of {'{'}&quot;header&quot;, &quot;field&quot;{'}'}. Valid fields: {fields.join(', ')}.
          </FieldDescription>
        </Field>
        {state?.error && <FieldError>{state.error}</FieldError>}
        <Button type="submit" disabled={pending} className="self-start">
          {pending ? 'Saving…' : 'Save Column Layout'}
        </Button>
      </FieldGroup>
    </form>
  )
}
