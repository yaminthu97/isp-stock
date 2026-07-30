'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldGroup, FieldLabel, FieldError, FieldSeparator } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog'
import { createJobAction } from '@/lib/actions/jobs'

type Team = { id: string; code: string; name: string }
type Installer = { id: string; name: string; teamId: string | null }
type ServicePlan = { id: string; label: string; mbps: number; amount: number }

const INSTALLATION_TYPES = [
  { value: 'NEW', label: 'New' },
  { value: 'RELOCATION_LV2', label: 'Relocation Lv2' },
  { value: 'RENEW', label: 'Renew' },
]

export function JobFormDialog({
  teams,
  installers,
  plans,
  trigger,
}: {
  teams: Team[]
  installers: Installer[]
  plans: ServicePlan[]
  trigger: React.ReactElement
}) {
  const [open, setOpen] = useState(false)
  const [state, formAction, pending] = useActionState(createJobAction, undefined)

  // Close the dialog in response to a successful submission. Done during
  // render (not an effect) per React's "adjust state based on a state
  // change" pattern — https://react.dev/learn/you-might-not-need-an-effect
  const [prevState, setPrevState] = useState(state)
  if (state !== prevState) {
    setPrevState(state)
    if (state?.success) setOpen(false)
  }

  const [teamId, setTeamId] = useState<string | undefined>(undefined)
  const [packageLabel, setPackageLabel] = useState('')
  const [amount, setAmount] = useState<number | string>('')
  const teamInstallers = installers.filter((i) => i.teamId === teamId)

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) {
          setTeamId(undefined)
          setPackageLabel('')
          setAmount('')
        }
      }}
    >
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New Job</DialogTitle>
          <DialogDescription>For work orders the ISP sends ahead of installation. Assign a team now, or leave unassigned.</DialogDescription>
        </DialogHeader>
        <form action={formAction}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="workOrderNumber">Work Order Number</FieldLabel>
              <Input id="workOrderNumber" name="workOrderNumber" required />
            </Field>
            <Field>
              <FieldLabel htmlFor="customerName">Customer Name</FieldLabel>
              <Input id="customerName" name="customerName" required />
            </Field>
            <Field>
              <FieldLabel htmlFor="phone">Phone</FieldLabel>
              <Input id="phone" name="phone" />
            </Field>
            <Field>
              <FieldLabel htmlFor="address">Address</FieldLabel>
              <Input id="address" name="address" />
            </Field>
            <Field>
              <FieldLabel htmlFor="township">Township</FieldLabel>
              <Input id="township" name="township" />
            </Field>

            <Field>
              <FieldLabel htmlFor="servicePlanId">Service Plan</FieldLabel>
              <Select
                name="servicePlanId"
                onValueChange={(planId) => {
                  const plan = plans.find((p) => p.id === planId)
                  if (plan) {
                    setPackageLabel(plan.label)
                    setAmount(plan.amount)
                  }
                }}
              >
                <SelectTrigger id="servicePlanId" className="w-full">
                  <SelectValue placeholder="Select plan (optional)" />
                </SelectTrigger>
                <SelectContent>
                  {plans.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.label} — {p.amount.toLocaleString()} MMK
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="package">Package Label</FieldLabel>
              <Input id="package" name="package" value={packageLabel} onChange={(e) => setPackageLabel(e.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="amount">Price (MMK)</FieldLabel>
              <Input id="amount" name="amount" type="number" min={0} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>

            <Field>
              <FieldLabel htmlFor="installationType">Installation Type</FieldLabel>
              <Select name="installationType" defaultValue="NEW">
                <SelectTrigger id="installationType" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INSTALLATION_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="appointmentDate">Appointment Date</FieldLabel>
              <Input id="appointmentDate" name="appointmentDate" type="date" />
            </Field>

            <FieldSeparator />

            <Field>
              <FieldLabel htmlFor="teamId">Assign to Team (optional)</FieldLabel>
              <Select name="teamId" onValueChange={(value) => setTeamId((value as string) || undefined)}>
                <SelectTrigger id="teamId" className="w-full">
                  <SelectValue placeholder="Leave unassigned" />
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
                <Select name="assignedInstallerId">
                  <SelectTrigger id="assignedInstallerId" className="w-full">
                    <SelectValue placeholder="Unassigned" />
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

            <Field>
              <FieldLabel htmlFor="notes">Notes</FieldLabel>
              <textarea
                id="notes"
                name="notes"
                rows={3}
                className="border-input flex w-full rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
              />
            </Field>

            {state?.error && <FieldError>{state.error}</FieldError>}
            <Button type="submit" disabled={pending}>
              {pending ? 'Creating…' : 'Create Job'}
            </Button>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
