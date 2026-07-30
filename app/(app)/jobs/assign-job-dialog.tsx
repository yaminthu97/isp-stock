'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Field, FieldGroup, FieldLabel, FieldError } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog'
import { assignJobAction } from '@/lib/actions/jobs'

type Team = { id: string; code: string; name: string }
type Installer = { id: string; name: string; teamId: string | null }
type Job = { id: string; assignedTeamId: string | null; assignedInstallerId: string | null }

export function AssignJobDialog({
  job,
  teams,
  installers,
  trigger,
}: {
  job: Job
  teams: Team[]
  installers: Installer[]
  trigger: React.ReactElement
}) {
  const [open, setOpen] = useState(false)
  const [state, formAction, pending] = useActionState(assignJobAction, undefined)

  // Close the dialog in response to a successful submission. Done during
  // render (not an effect) per React's "adjust state based on a state
  // change" pattern — https://react.dev/learn/you-might-not-need-an-effect
  const [prevState, setPrevState] = useState(state)
  if (state !== prevState) {
    setPrevState(state)
    if (state?.success) setOpen(false)
  }

  const [teamId, setTeamId] = useState(job.assignedTeamId ?? undefined)
  const teamInstallers = installers.filter((i) => i.teamId === teamId)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign Job</DialogTitle>
          <DialogDescription>Choose the installing team, and optionally a specific installer.</DialogDescription>
        </DialogHeader>
        <form action={formAction}>
          <FieldGroup>
            <input type="hidden" name="id" value={job.id} />
            <Field>
              <FieldLabel htmlFor="teamId">Team</FieldLabel>
              <Select name="teamId" defaultValue={job.assignedTeamId ?? undefined} onValueChange={(value) => setTeamId((value as string) ?? undefined)}>
                <SelectTrigger id="teamId" className="w-full">
                  <SelectValue placeholder="Select team">
                    {(value: string | null) => {
                      const team = teams.find((t) => t.id === value)
                      return team ? `${team.code} — ${team.name}` : 'Select team'
                    }}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {teams.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.code} — {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            {teamId && (
              <Field>
                <FieldLabel htmlFor="assignedInstallerId">Installer (optional)</FieldLabel>
                <Select name="assignedInstallerId" defaultValue={job.assignedInstallerId ?? undefined}>
                  <SelectTrigger id="assignedInstallerId" className="w-full">
                    <SelectValue placeholder="Unassigned">
                      {(value: string | null) => teamInstallers.find((i) => i.id === value)?.name ?? 'Unassigned'}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {teamInstallers.map((i) => (
                      <SelectItem key={i.id} value={i.id}>
                        {i.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}

            {state?.error && <FieldError>{state.error}</FieldError>}
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : 'Save Assignment'}
            </Button>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
