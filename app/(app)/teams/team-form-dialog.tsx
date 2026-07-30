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
import { createTeamAction, updateTeamAction } from '@/lib/actions/teams'

type Team = { id: string; code: string; name: string }

export function TeamFormDialog({ team, trigger }: { team?: Team; trigger: React.ReactElement }) {
  const [open, setOpen] = useState(false)
  const action = team ? updateTeamAction : createTeamAction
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
          <DialogTitle>{team ? `Edit ${team.code}` : 'New Team'}</DialogTitle>
          <DialogDescription>
            {team
              ? 'Codes are immutable once created — they are referenced by every stock transaction and job.'
              : 'Codes cannot be changed after creation.'}
          </DialogDescription>
        </DialogHeader>
        <form action={formAction}>
          <FieldGroup>
            {team && <input type="hidden" name="id" value={team.id} />}
            <Field>
              <FieldLabel htmlFor="code">Code</FieldLabel>
              <Input id="code" name="code" defaultValue={team?.code} disabled={!!team} required />
            </Field>
            <Field>
              <FieldLabel htmlFor="name">Name</FieldLabel>
              <Input id="name" name="name" defaultValue={team?.name} required />
            </Field>
            {state?.error && <FieldError>{state.error}</FieldError>}
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : team ? 'Save changes' : 'Create team'}
            </Button>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
