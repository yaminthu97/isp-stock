'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldGroup, FieldLabel, FieldError, FieldSeparator } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { resolveComplaintAction } from '@/lib/actions/complaints'

type Material = { id: string; code: string; name: string; unit: string }

export function ResolveComplaintForm({
  complaintId,
  quantityMaterials,
  serialMaterials,
}: {
  complaintId: string
  quantityMaterials: Material[]
  serialMaterials: Material[]
}) {
  const [state, formAction, pending] = useActionState(resolveComplaintAction, undefined)
  const dropCableMaterial = quantityMaterials.find((m) => m.code === 'A7')

  const [drumBefore, setDrumBefore] = useState('')
  const [drumAfter, setDrumAfter] = useState('')
  const computedCableLength =
    drumBefore !== '' && drumAfter !== '' && Number(drumBefore) > Number(drumAfter) ? Number(drumBefore) - Number(drumAfter) : null

  return (
    <form action={formAction}>
      <FieldGroup>
        <input type="hidden" name="complaintId" value={complaintId} />

        <Field>
          <FieldLabel htmlFor="oldSerialNumber">Faulty Serial (if swapping)</FieldLabel>
          <Input id="oldSerialNumber" name="oldSerialNumber" placeholder="Serial being removed" />
        </Field>
        <Field>
          <FieldLabel htmlFor="oldSerialAction">Faulty Unit Outcome</FieldLabel>
          <Select name="oldSerialAction" defaultValue="DAMAGED">
            <SelectTrigger id="oldSerialAction" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="DAMAGED">Damaged</SelectItem>
              <SelectItem value="LOST">Lost</SelectItem>
            </SelectContent>
          </Select>
        </Field>

        <FieldSeparator />

        <Field>
          <FieldLabel>Materials Used</FieldLabel>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Material</TableHead>
                <TableHead className="w-40 text-right">Quantity / Serial</TableHead>
                {dropCableMaterial && (
                  <>
                    <TableHead className="w-24 text-right">Drum Before</TableHead>
                    <TableHead className="w-24 text-right">Drum After</TableHead>
                    <TableHead className="w-24">Drum No</TableHead>
                  </>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {serialMaterials.map((material) => (
                <TableRow key={material.id}>
                  <TableCell className="font-mono">
                    {material.code} <span className="text-muted-foreground">{material.name}</span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Input name={`serial_${material.id}`} placeholder="Replacement serial" className="w-40 text-right" />
                  </TableCell>
                  {dropCableMaterial && (
                    <>
                      <TableCell />
                      <TableCell />
                      <TableCell />
                    </>
                  )}
                </TableRow>
              ))}
              {quantityMaterials.map((material) => {
                const isDropCable = material.id === dropCableMaterial?.id
                return (
                  <TableRow key={material.id}>
                    <TableCell className="font-mono">
                      {material.code} <span className="text-muted-foreground">{material.name}</span>
                    </TableCell>
                    <TableCell className="text-right">
                      {isDropCable ? (
                        <span className="text-sm text-muted-foreground">{computedCableLength != null ? `${computedCableLength} m` : '—'}</span>
                      ) : (
                        <Input type="number" min={0} step={1} name={`qty_${material.id}`} className="w-20 text-right" />
                      )}
                    </TableCell>
                    {dropCableMaterial &&
                      (isDropCable ? (
                        <>
                          <TableCell className="text-right">
                            <Input
                              type="number"
                              min={0}
                              name="cableDrumMeterBefore"
                              value={drumBefore}
                              onChange={(e) => setDrumBefore(e.target.value)}
                              className="w-20 text-right"
                            />
                          </TableCell>
                          <TableCell className="text-right">
                            <Input
                              type="number"
                              min={0}
                              name="cableDrumMeterAfter"
                              value={drumAfter}
                              onChange={(e) => setDrumAfter(e.target.value)}
                              className="w-20 text-right"
                            />
                          </TableCell>
                          <TableCell>
                            <Input name="cableDrumNo" className="w-20" />
                          </TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell />
                          <TableCell />
                          <TableCell />
                        </>
                      ))}
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Field>

        {state?.error && <FieldError>{state.error}</FieldError>}
        <Button type="submit" disabled={pending}>
          {pending ? 'Resolving…' : 'Mark Resolved'}
        </Button>
      </FieldGroup>
    </form>
  )
}
