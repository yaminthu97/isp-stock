'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldGroup, FieldLabel, FieldError, FieldSeparator } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { confirmWorkOrderAction } from '@/lib/actions/imports'
import type { WorkOrderExtraction } from '@/schemas/work-order-extraction'

type Team = { id: string; code: string; name: string }
type Material = { id: string; code: string; name: string; unit: string }
type ServicePlan = { id: string; label: string; mbps: number; amount: number }

const INSTALLATION_TYPES = [
  { value: 'NEW', label: 'New' },
  { value: 'RELOCATION_LV2', label: 'Relocation Lv2' },
  { value: 'RENEW', label: 'Renew' },
]

function normalize(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '')
}

// Best-effort convenience prefill only — the user can always correct it.
function matchMaterialLine(extracted: WorkOrderExtraction | null, materialName: string) {
  if (!extracted) return undefined
  const target = normalize(materialName)
  return extracted.materialsUsed.find((line) => {
    const candidate = normalize(line.materialName)
    return candidate.includes(target) || target.includes(candidate)
  })
}

function matchTeam(teams: Team[], teamCode: string | null | undefined) {
  if (!teamCode) return undefined
  const target = normalize(teamCode)
  return teams.find((t) => normalize(t.code) === target)
}

function matchSerialMaterial(serialMaterials: Material[], isDualBand: boolean | null | undefined) {
  if (isDualBand) return serialMaterials.find((m) => /dual/i.test(m.name))
  return serialMaterials.find((m) => !/dual/i.test(m.name)) ?? serialMaterials[0]
}

// The form usually just writes a bare number ("30") for the Mbps speed —
// match it against the price list by speed, not by exact label text.
function matchServicePlan(plans: ServicePlan[], planOrPackage: string | null | undefined) {
  if (!planOrPackage) return undefined
  const mbps = parseInt(planOrPackage.replace(/[^0-9]/g, ''), 10)
  if (!Number.isFinite(mbps)) return undefined
  return plans.find((p) => p.mbps === mbps)
}

function planLabel(plan: ServicePlan) {
  return `${plan.label} — ${plan.amount.toLocaleString()} MMK`
}

export function ConfirmForm({
  sourceDocumentId,
  disabled,
  extracted,
  teams,
  quantityMaterials,
  serialMaterials,
  plans,
  lowConfidenceFields,
}: {
  sourceDocumentId: string
  disabled: boolean
  extracted: WorkOrderExtraction | null
  teams: Team[]
  quantityMaterials: Material[]
  serialMaterials: Material[]
  plans: ServicePlan[]
  lowConfidenceFields: string[]
}) {
  const [state, formAction, pending] = useActionState(confirmWorkOrderAction, undefined)

  const isLowConfidence = (field: string) => lowConfidenceFields.some((f) => normalize(f).includes(normalize(field)))
  const matchedTeam = matchTeam(teams, extracted?.teamCode)
  const defaultSerialMaterial = matchSerialMaterial(serialMaterials, extracted?.onuIsDualBand)
  const dropCableMaterial = quantityMaterials.find((m) => m.code === 'A7')
  const dropCableMatch = dropCableMaterial ? matchMaterialLine(extracted, dropCableMaterial.name) : undefined
  const matchedPlan = matchServicePlan(plans, extracted?.planOrPackage)

  const [servicePlanId, setServicePlanId] = useState(matchedPlan?.id)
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
            <FieldLabel htmlFor="customerName">
              Customer Name {isLowConfidence('customerName') && <Badge variant="secondary">AI unsure</Badge>}
            </FieldLabel>
            <Input id="customerName" name="customerName" defaultValue={extracted?.customerName ?? ''} required />
          </Field>

          <Field>
            <FieldLabel htmlFor="phone">Phone {isLowConfidence('phone') && <Badge variant="secondary">AI unsure</Badge>}</FieldLabel>
            <Input id="phone" name="phone" defaultValue={extracted?.phone ?? ''} />
          </Field>

          <Field>
            <FieldLabel htmlFor="address">
              Address {isLowConfidence('address') && <Badge variant="secondary">AI unsure</Badge>}
            </FieldLabel>
            <Input id="address" name="address" defaultValue={extracted?.address ?? ''} />
          </Field>

          <Field>
            <FieldLabel htmlFor="township">Township</FieldLabel>
            <Input id="township" name="township" defaultValue={extracted?.township ?? ''} />
          </Field>

          <Field>
            <FieldLabel htmlFor="servicePlanId">
              Service Plan {isLowConfidence('planOrPackage') && <Badge variant="secondary">AI unsure</Badge>}
            </FieldLabel>
            <Select name="servicePlanId" defaultValue={servicePlanId} onValueChange={(value) => setServicePlanId((value as string) || undefined)}>
              <SelectTrigger id="servicePlanId" className="w-full">
                <SelectValue placeholder="Select plan (optional)">
                  {(value: string | null) => {
                    const plan = plans.find((p) => p.id === value)
                    return plan ? planLabel(plan) : 'Select plan (optional)'
                  }}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {plans.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {planLabel(p)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel htmlFor="workOrderNumber">
              Work Order Number {isLowConfidence('workOrderNumber') && <Badge variant="secondary">AI unsure</Badge>}
            </FieldLabel>
            <Input id="workOrderNumber" name="workOrderNumber" defaultValue={extracted?.workOrderNumber ?? ''} required />
          </Field>

          <Field>
            <FieldLabel htmlFor="activationDate">
              Activation Date {isLowConfidence('activationDate') && <Badge variant="secondary">AI unsure</Badge>}
            </FieldLabel>
            <Input id="activationDate" name="activationDate" type="date" defaultValue={extracted?.activationDate ?? ''} />
          </Field>

          <Field>
            <FieldLabel htmlFor="installationType">Installation Type</FieldLabel>
            <Select name="installationType" defaultValue={extracted?.installationType ?? 'NEW'}>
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
            <FieldLabel htmlFor="teamId">
              Installing Team {isLowConfidence('teamCode') && <Badge variant="secondary">AI unsure</Badge>}
            </FieldLabel>
            <Select name="teamId" defaultValue={matchedTeam?.id}>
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

          <Field>
            <FieldLabel htmlFor="notes">Remark</FieldLabel>
            <textarea
              id="notes"
              name="notes"
              rows={3}
              defaultValue={[extracted?.technicianName ? `Technician: ${extracted.technicianName}` : null, extracted?.notes]
                .filter(Boolean)
                .join('\n')}
              className="border-input flex w-full rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
            />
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
                {serialMaterials.map((material) => {
                  const isDefault = material.id === defaultSerialMaterial?.id
                  return (
                    <TableRow key={material.id}>
                      <TableCell className="font-mono">
                        {material.code} <span className="text-muted-foreground">{material.name}</span>
                      </TableCell>
                      <TableCell className="text-right">
                        <Input
                          name={`serial_${material.id}`}
                          placeholder="Serial number"
                          defaultValue={isDefault ? extracted?.onuSerialNumber ?? '' : ''}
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
                  )
                })}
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
              {pending ? 'Confirming…' : 'Confirm & Create Job'}
            </Button>
          )}
        </FieldGroup>
      </fieldset>
    </form>
  )
}
