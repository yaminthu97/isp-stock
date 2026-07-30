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
import { createStockTransactionAction } from '@/lib/actions/stock'
import type { Role } from '@/generated/prisma/enums'

type Material = { id: string; code: string; name: string }
type Team = { id: string; code: string }

const TYPE_OPTIONS: { value: string; label: string; roles: Role[] }[] = [
  { value: 'RECEIVE', label: 'Receive from ISP', roles: ['ADMIN', 'MANAGER'] },
  { value: 'TRANSFER', label: 'Issue / Transfer', roles: ['ADMIN', 'MANAGER'] },
  { value: 'RETURN', label: 'Return to Company', roles: ['ADMIN', 'MANAGER', 'TEAM_LEADER'] },
  { value: 'ADJUSTMENT', label: 'Adjustment', roles: ['ADMIN', 'MANAGER'] },
  { value: 'LOST', label: 'Lost', roles: ['ADMIN', 'MANAGER', 'TEAM_LEADER'] },
  { value: 'DAMAGED', label: 'Damaged', roles: ['ADMIN', 'MANAGER', 'TEAM_LEADER'] },
  { value: 'FOUND', label: 'Found', roles: ['ADMIN', 'MANAGER', 'TEAM_LEADER'] },
]

export function NewTransactionDialog({
  materials,
  teams,
  user,
}: {
  materials: Material[]
  teams: Team[]
  user: { role: Role; teamId: string | null }
}) {
  const availableTypes = TYPE_OPTIONS.filter((t) => t.roles.includes(user.role))
  const [open, setOpen] = useState(false)
  const [type, setType] = useState(availableTypes[0]?.value ?? 'RETURN')
  const [state, formAction, pending] = useActionState(createStockTransactionAction, undefined)

  // Close the dialog in response to a successful submission. Done during
  // render (not an effect) per React's "adjust state based on a state
  // change" pattern — https://react.dev/learn/you-might-not-need-an-effect
  const [prevState, setPrevState] = useState(state)
  if (state !== prevState) {
    setPrevState(state)
    if (state?.success) setOpen(false)
  }

  if (availableTypes.length === 0) return null

  const showsCompanyOwnedTeamField = user.role !== 'TEAM_LEADER'
  const ownTeam = teams.find((t) => t.id === user.teamId)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button>New Transaction</Button>} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New Stock Transaction</DialogTitle>
          <DialogDescription>Every movement is recorded — balances are derived, never edited directly.</DialogDescription>
        </DialogHeader>
        <form action={formAction}>
          <FieldGroup>
            <input type="hidden" name="type" value={type} />
            <Field>
              <FieldLabel htmlFor="type-select">Type</FieldLabel>
              <Select value={type} onValueChange={(value) => value && setType(value)}>
                <SelectTrigger id="type-select" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {availableTypes.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="materialId">Material</FieldLabel>
              <Select name="materialId">
                <SelectTrigger id="materialId" className="w-full">
                  <SelectValue placeholder="Select material" />
                </SelectTrigger>
                <SelectContent>
                  {materials.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.code} — {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            {type === 'TRANSFER' && (
              <>
                <Field>
                  <FieldLabel htmlFor="fromTeamId">From</FieldLabel>
                  <Select name="fromTeamId" defaultValue="COMPANY">
                    <SelectTrigger id="fromTeamId" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="COMPANY">Company</SelectItem>
                      {teams.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="toTeamId">To</FieldLabel>
                  <Select name="toTeamId">
                    <SelectTrigger id="toTeamId" className="w-full">
                      <SelectValue placeholder="Select destination" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="COMPANY">Company</SelectItem>
                      {teams.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </>
            )}

            {type === 'RETURN' &&
              (showsCompanyOwnedTeamField ? (
                <Field>
                  <FieldLabel htmlFor="fromTeamId">From Team</FieldLabel>
                  <Select name="fromTeamId">
                    <SelectTrigger id="fromTeamId" className="w-full">
                      <SelectValue placeholder="Select team" />
                    </SelectTrigger>
                    <SelectContent>
                      {teams.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              ) : (
                <input type="hidden" name="fromTeamId" value={user.teamId ?? ''} />
              ))}

            {(type === 'LOST' || type === 'DAMAGED' || type === 'FOUND') &&
              (showsCompanyOwnedTeamField ? (
                <Field>
                  <FieldLabel htmlFor="teamId">Location</FieldLabel>
                  <Select name="teamId" defaultValue="COMPANY">
                    <SelectTrigger id="teamId" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="COMPANY">Company</SelectItem>
                      {teams.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              ) : (
                <input type="hidden" name="teamId" value={user.teamId ?? ''} />
              ))}

            {type === 'ADJUSTMENT' && (
              <>
                <Field>
                  <FieldLabel htmlFor="teamId">Location</FieldLabel>
                  <Select name="teamId" defaultValue="COMPANY">
                    <SelectTrigger id="teamId" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="COMPANY">Company</SelectItem>
                      {teams.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.code}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="delta">Adjustment amount (+/-)</FieldLabel>
                  <Input id="delta" name="delta" type="number" step={1} placeholder="e.g. -5 or 12" required />
                </Field>
              </>
            )}

            {type !== 'ADJUSTMENT' && (
              <Field>
                <FieldLabel htmlFor="quantity">Quantity</FieldLabel>
                <Input id="quantity" name="quantity" type="number" min={1} step={1} required />
              </Field>
            )}

            {!showsCompanyOwnedTeamField && ownTeam && type !== 'TRANSFER' && (
              <p className="text-xs text-muted-foreground">Recording against your team: {ownTeam.code}</p>
            )}

            <Field>
              <FieldLabel htmlFor="note">Note {type === 'ADJUSTMENT' && '(required)'}</FieldLabel>
              <Input id="note" name="note" required={type === 'ADJUSTMENT'} />
            </Field>

            {state?.error && <FieldError>{state.error}</FieldError>}
            <Button type="submit" disabled={pending}>
              {pending ? 'Recording…' : 'Record transaction'}
            </Button>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  )
}
