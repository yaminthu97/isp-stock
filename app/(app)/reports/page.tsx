import { requireUser } from '@/lib/dal'
import { prisma } from '@/lib/prisma'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

const TYPE_LABELS: Record<string, string> = {
  RECEIVE: 'Receive',
  TRANSFER: 'Transfer',
  RETURN: 'Return',
  ADJUSTMENT: 'Adjustment',
  LOST: 'Lost',
  DAMAGED: 'Damaged',
  FOUND: 'Found',
  INSTALL: 'Install',
  COMPLAINT_USE: 'Complaint Use',
}

function locationLabel(locationType: string, teamCode: string | undefined) {
  if (locationType === 'COMPANY') return 'Company'
  if (locationType === 'WRITEOFF') return 'Write-off'
  return teamCode ?? 'Team'
}

function daysAgo(n: number) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>
}) {
  const user = await requireUser()
  const { from, to } = await searchParams

  const rangeStart = from ? new Date(from) : daysAgo(30)
  const rangeEnd = to ? new Date(to) : new Date()
  const teamScope = user.role === 'TEAM_LEADER' ? user.teamId : undefined

  const [teams, materials, balances, recentTransactions, usageByMaterial, usageByTeam, installationJobs, billedJobs, complaints] =
    await Promise.all([
      prisma.team.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
      prisma.material.findMany({ where: { isActive: true, trackingType: 'QUANTITY' }, orderBy: { code: 'asc' } }),
      prisma.stockBalance.findMany({ where: teamScope ? { locationKey: teamScope } : undefined }),
      prisma.stockTransaction.findMany({
        where: {
          occurredAt: { gte: rangeStart, lte: rangeEnd },
          ...(teamScope ? { OR: [{ fromTeamId: teamScope }, { toTeamId: teamScope }] } : {}),
        },
        take: 100,
        orderBy: { occurredAt: 'desc' },
        include: { material: true, fromTeam: true, toTeam: true, performedBy: true },
      }),
      prisma.stockTransaction.groupBy({
        by: ['materialId', 'type'],
        where: {
          type: { in: ['INSTALL', 'COMPLAINT_USE'] },
          occurredAt: { gte: rangeStart, lte: rangeEnd },
          ...(teamScope ? { fromTeamId: teamScope } : {}),
        },
        _sum: { quantity: true },
      }),
      prisma.stockTransaction.groupBy({
        by: ['fromTeamId', 'type'],
        where: {
          type: { in: ['INSTALL', 'COMPLAINT_USE'] },
          occurredAt: { gte: rangeStart, lte: rangeEnd },
          ...(teamScope ? { fromTeamId: teamScope } : {}),
        },
        _sum: { quantity: true },
      }),
      prisma.job.findMany({
        where: {
          status: 'COMPLETED',
          activationDate: { gte: rangeStart, lte: rangeEnd },
          ...(teamScope ? { assignedTeamId: teamScope } : {}),
        },
        take: 100,
        orderBy: { activationDate: 'desc' },
        include: { assignedTeam: true, servicePlan: true },
      }),
      prisma.billingBatchJob.findMany({
        where: { job: { activationDate: { gte: rangeStart, lte: rangeEnd }, ...(teamScope ? { assignedTeamId: teamScope } : {}) } },
        include: { job: { include: { assignedTeam: true } } },
      }),
      prisma.complaint.findMany({
        where: { reportedDate: { gte: rangeStart, lte: rangeEnd }, ...(teamScope ? { job: { assignedTeamId: teamScope } } : {}) },
        include: { job: { include: { assignedTeam: true } } },
      }),
    ])

  const balanceByKey = new Map(balances.map((b) => [`${b.materialId}:${b.locationKey}`, b.quantity]))
  const getBalance = (materialId: string, locationKey: string) => balanceByKey.get(`${materialId}:${locationKey}`) ?? 0

  const materialUsageMap = new Map<string, { install: number; complaint: number }>()
  for (const row of usageByMaterial) {
    const entry = materialUsageMap.get(row.materialId) ?? { install: 0, complaint: 0 }
    if (row.type === 'INSTALL') entry.install += row._sum.quantity ?? 0
    else entry.complaint += row._sum.quantity ?? 0
    materialUsageMap.set(row.materialId, entry)
  }

  const teamUsageMap = new Map<string, { install: number; complaint: number }>()
  for (const row of usageByTeam) {
    if (!row.fromTeamId) continue
    const entry = teamUsageMap.get(row.fromTeamId) ?? { install: 0, complaint: 0 }
    if (row.type === 'INSTALL') entry.install += row._sum.quantity ?? 0
    else entry.complaint += row._sum.quantity ?? 0
    teamUsageMap.set(row.fromTeamId, entry)
  }

  const billedByTeam = new Map<string, { count: number; amount: number }>()
  for (const bbj of billedJobs) {
    const key = bbj.job.assignedTeam?.code ?? 'Unassigned'
    const entry = billedByTeam.get(key) ?? { count: 0, amount: 0 }
    entry.count += 1
    entry.amount += bbj.amount
    billedByTeam.set(key, entry)
  }

  const complaintsByStatus = new Map<string, number>()
  for (const c of complaints) {
    complaintsByStatus.set(c.status, (complaintsByStatus.get(c.status) ?? 0) + 1)
  }

  const serialStatusCounts = await prisma.materialSerial.groupBy({
    by: ['status'],
    where: teamScope ? { currentTeamId: teamScope } : undefined,
    _count: true,
  })

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Reports</h1>
        <p className="text-sm text-muted-foreground">
          Every number here is derived from the stock/job ledgers already built — nothing is computed outside them.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <form className="flex flex-wrap items-end gap-3" action="/reports">
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground" htmlFor="from">
                From
              </label>
              <Input id="from" name="from" type="date" defaultValue={rangeStart.toISOString().slice(0, 10)} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground" htmlFor="to">
                To
              </label>
              <Input id="to" name="to" type="date" defaultValue={rangeEnd.toISOString().slice(0, 10)} />
            </div>
            <Button type="submit" variant="outline">
              Apply
            </Button>
            <span className="text-xs text-muted-foreground">Date range applies to every report below except Current Stock and Serial Status.</span>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Current Stock</CardTitle>
          <CardDescription>Live balances, quantity-tracked materials only</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Material</TableHead>
                {!teamScope && <TableHead className="text-right">Company</TableHead>}
                {teams
                  .filter((t) => !teamScope || t.id === teamScope)
                  .map((t) => (
                    <TableHead key={t.id} className="text-right">
                      {t.code}
                    </TableHead>
                  ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {materials.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="font-mono">{m.code}</TableCell>
                  {!teamScope && <TableCell className="text-right">{getBalance(m.id, 'COMPANY')}</TableCell>}
                  {teams
                    .filter((t) => !teamScope || t.id === teamScope)
                    .map((t) => (
                      <TableCell key={t.id} className="text-right">
                        {getBalance(m.id, t.id)}
                      </TableCell>
                    ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Stock History</CardTitle>
          <CardDescription>Latest {recentTransactions.length} movements in range (max 100 shown)</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Material</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead>From</TableHead>
                <TableHead>To</TableHead>
                <TableHead>By</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {recentTransactions.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>{new Date(t.occurredAt).toLocaleDateString()}</TableCell>
                  <TableCell>{TYPE_LABELS[t.type] ?? t.type}</TableCell>
                  <TableCell className="font-mono">{t.material.code}</TableCell>
                  <TableCell className="text-right">{t.quantity}</TableCell>
                  <TableCell>{locationLabel(t.fromLocationType, t.fromTeam?.code)}</TableCell>
                  <TableCell>{locationLabel(t.toLocationType, t.toTeam?.code)}</TableCell>
                  <TableCell>{t.performedBy.name}</TableCell>
                </TableRow>
              ))}
              {recentTransactions.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground">
                    No movements in range.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Material Usage</CardTitle>
            <CardDescription>Install vs. complaint consumption in range</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Material</TableHead>
                  <TableHead className="text-right">Install</TableHead>
                  <TableHead className="text-right">Complaint</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {materials.map((m) => {
                  const usage = materialUsageMap.get(m.id)
                  if (!usage) return null
                  return (
                    <TableRow key={m.id}>
                      <TableCell className="font-mono">{m.code}</TableCell>
                      <TableCell className="text-right">{usage.install}</TableCell>
                      <TableCell className="text-right">{usage.complaint}</TableCell>
                      <TableCell className="text-right">{usage.install + usage.complaint}</TableCell>
                    </TableRow>
                  )
                })}
                {materialUsageMap.size === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground">
                      No usage in range.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Team Usage</CardTitle>
            <CardDescription>Materials consumed per team in range</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Team</TableHead>
                  <TableHead className="text-right">Install</TableHead>
                  <TableHead className="text-right">Complaint</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {teams
                  .filter((t) => !teamScope || t.id === teamScope)
                  .map((t) => {
                    const usage = teamUsageMap.get(t.id) ?? { install: 0, complaint: 0 }
                    return (
                      <TableRow key={t.id}>
                        <TableCell>{t.code}</TableCell>
                        <TableCell className="text-right">{usage.install}</TableCell>
                        <TableCell className="text-right">{usage.complaint}</TableCell>
                        <TableCell className="text-right">{usage.install + usage.complaint}</TableCell>
                      </TableRow>
                    )
                  })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Installation History</CardTitle>
          <CardDescription>Completed jobs with an activation date in range (max 100 shown)</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Work Order #</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Team</TableHead>
                <TableHead>Package</TableHead>
                <TableHead>Activation Date</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {installationJobs.map((job) => (
                <TableRow key={job.id}>
                  <TableCell className="font-mono">{job.workOrderNumber}</TableCell>
                  <TableCell>{job.customerName}</TableCell>
                  <TableCell>{job.assignedTeam?.code ?? '—'}</TableCell>
                  <TableCell>{job.package ?? '—'}</TableCell>
                  <TableCell>{job.activationDate ? new Date(job.activationDate).toLocaleDateString() : '—'}</TableCell>
                  <TableCell className="text-right">{job.amount != null ? job.amount.toLocaleString() : '—'}</TableCell>
                </TableRow>
              ))}
              {installationJobs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    No completed installations in range.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Billing Report</CardTitle>
            <CardDescription>Billed amount per team, jobs activated in range</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Team</TableHead>
                  <TableHead className="text-right">Jobs</TableHead>
                  <TableHead className="text-right">Total (MMK)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...billedByTeam.entries()].map(([team, agg]) => (
                  <TableRow key={team}>
                    <TableCell>{team}</TableCell>
                    <TableCell className="text-right">{agg.count}</TableCell>
                    <TableCell className="text-right">{agg.amount.toLocaleString()}</TableCell>
                  </TableRow>
                ))}
                {billedByTeam.size === 0 && (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center text-muted-foreground">
                      No billed jobs in range.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Complaint Report</CardTitle>
            <CardDescription>Reported in range, by status</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Count</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'].map((status) => (
                  <TableRow key={status}>
                    <TableCell>
                      <Badge variant="secondary">{status.replaceAll('_', ' ')}</Badge>
                    </TableCell>
                    <TableCell className="text-right">{complaintsByStatus.get(status) ?? 0}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Serial Number Status</CardTitle>
          <CardDescription>Current status breakdown — search a specific serial on the Serials page for its full history</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Count</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {serialStatusCounts.map((row) => (
                <TableRow key={row.status}>
                  <TableCell>
                    <Badge variant="secondary">{row.status.replaceAll('_', ' ')}</Badge>
                  </TableCell>
                  <TableCell className="text-right">{row._count}</TableCell>
                </TableRow>
              ))}
              {serialStatusCounts.length === 0 && (
                <TableRow>
                  <TableCell colSpan={2} className="text-center text-muted-foreground">
                    No serials registered.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
