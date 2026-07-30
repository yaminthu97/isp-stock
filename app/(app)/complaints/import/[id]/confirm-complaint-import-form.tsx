'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldGroup, FieldLabel, FieldError, FieldSeparator } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { confirmComplaintImportAction } from '@/lib/actions/complaints'
import type { ComplaintExtraction } from '@/schemas/complaint-extraction'

type Material = { id: string; code: string; name: string; unit: string }

function normalize(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '')
}

function matchMaterialLine(extracted: ComplaintExtraction | null, materialName: string) {
  if (!extracted) return undefined
  const target = normalize(materialName)
  return extracted.materialsUsed.find((line) => {
    const candidate = normalize(line.materialName)
    return candidate.includes(target) || target.includes(candidate)
  })
}

export function ConfirmComplaintImportForm({
  sourceDocumentId,
  disabled,
  extracted,
  quantityMaterials,
  serialMaterials,
  lowConfidenceFields,
}: {
  sourceDocumentId: string
  disabled: boolean
  extracted: ComplaintExtraction | null
  quantityMaterials: Material[]
  serialMaterials: Material[]
  lowConfidenceFields: string[]
}) {
  const [state, formAction, pending] = useActionState(confirmComplaintImportAction, undefined)

  const isLowConfidence = (field: string) => lowConfidenceFields.some((f) => normalize(f).includes(normalize(field)))
  const dropCableMaterial = quantityMaterials.find((m) => m.code === 'A7')
  const dropCableMatch = dropCableMaterial ? matchMaterialLine(extracted, dropCableMaterial.name) : undefined

  const [drumBefore, setDrumBefore] = useState(dropCableMatch?.cableDrumMeterBefore ?? '')
  const [drumAfter, setDrumAfter] = useState(dropCableMatch?.cableDrumMeterAfter ?? '')
  const computedCableLength =
    drumBefore !== '' && drumAfter !== '' && Number(drumBefore) > Number(drumAfter) ? Number(drumBefore) - Number(drumAfter) : null

  return (
    <form action={formAction}>
      <fieldset disabled={disabled} className="contents">
        <FieldGroup>
          <input type="hidden" name="sourceDocumentId" value={sourceDocumentId} />

          <Field>
            <FieldLabel htmlFor="workOrderNumber">
              Work Order Number {isLowConfidence('workOrderNumber') && <Badge variant="secondary">AI unsure</Badge>}
            </FieldLabel>
            <Input id="workOrderNumber" name="workOrderNumber" defaultValue={extracted?.workOrderNumber ?? ''} required />
          </Field>

          {extracted?.customerName && (
            <p className="text-xs text-muted-foreground">
              Form shows customer: <span className="font-medium">{extracted.customerName}</span> — double-check this matches the job above.
            </p>
          )}

          <Field>
            <FieldLabel htmlFor="reportedDate">Reported Date</FieldLabel>
            <Input id="reportedDate" name="reportedDate" type="date" defaultValue={extracted?.reportedDate ?? ''} />
          </Field>

          <Field>
            <FieldLabel htmlFor="description">Description</FieldLabel>
            <textarea
              id="description"
              name="description"
              rows={3}
              defaultValue={extracted?.description ?? ''}
              className="border-input flex w-full rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
            />
          </Field>

          <FieldSeparator />

          <Field>
            <FieldLabel htmlFor="oldSerialNumber">Faulty Serial (if swapping)</FieldLabel>
            <Input id="oldSerialNumber" name="oldSerialNumber" defaultValue={extracted?.oldSerialNumber ?? ''} placeholder="Serial being removed" />
          </Field>
          <Field>
            <FieldLabel htmlFor="oldSerialAction">Faulty Unit Outcome</FieldLabel>
            <Select name="oldSerialAction" defaultValue={extracted?.oldSerialAction ?? 'DAMAGED'}>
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
                {serialMaterials.map((material, index) => (
                  <TableRow key={material.id}>
                    <TableCell className="font-mono">
                      {material.code} <span className="text-muted-foreground">{material.name}</span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Input
                        name={`serial_${material.id}`}
                        placeholder="Replacement serial"
                        defaultValue={index === 0 ? extracted?.newSerialNumber ?? '' : ''}
                        className="w-40 text-right"
                      />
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
                  const match = matchMaterialLine(extracted, material.name)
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
                          <Input
                            type="number"
                            min={0}
                            step={1}
                            name={`qty_${material.id}`}
                            defaultValue={match?.quantity ?? ''}
                            className="w-20 text-right"
                          />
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
                              <Input name="cableDrumNo" defaultValue={dropCableMatch?.cableDrumNo ?? ''} className="w-20" />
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

          {!disabled && (
            <Button type="submit" disabled={pending}>
              {pending ? 'Confirming…' : 'Confirm & Resolve Complaint'}
            </Button>
          )}
        </FieldGroup>
      </fieldset>
    </form>
  )
}
