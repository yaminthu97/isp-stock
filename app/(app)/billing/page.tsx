import { requireUser } from '@/lib/dal'
import { prisma } from '@/lib/prisma'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ListPagination } from '@/components/list-pagination'
import { ServicePlanFormDialog } from './service-plan-form-dialog'
import { ToggleActiveButton } from './toggle-active-button'
import { GenerateBatchForm } from './generate-batch-form'

const PAGE_SIZE = 20

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ batchPage?: string; planQ?: string; planStatus?: string; planPage?: string }>
}) {
  const user = await requireUser()
  const canManage = user.role === 'ADMIN' || user.role === 'MANAGER'
  const { batchPage: batchPageParam, planQ, planStatus, planPage: planPageParam } = await searchParams
  const batchPage = Math.max(1, Number(batchPageParam) || 1)
  const planPage = Math.max(1, Number(planPageParam) || 1)

  const planWhere = {
    ...(planQ ? { label: { contains: planQ, mode: 'insensitive' as const } } : {}),
    ...(planStatus ? { isActive: planStatus === 'active' } : {}),
  }

  const [plans, planTotal, batches, batchTotal] = await Promise.all([
    prisma.servicePlan.findMany({ where: planWhere, orderBy: { mbps: 'asc' }, skip: (planPage - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.servicePlan.count({ where: planWhere }),
    prisma.billingBatch.findMany({
      include: { generatedBy: true, jobs: true },
      orderBy: { generatedAt: 'desc' },
      skip: (batchPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.billingBatch.count(),
  ])

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Billing</h1>
        <p className="text-sm text-muted-foreground">Bi-weekly export to the ISP template, and the prices used to confirm work orders.</p>
      </div>

      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle>Generate Billing Export</CardTitle>
            <CardDescription>
              Collects every completed job with an activation date in range that isn&apos;t already in a prior export.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <GenerateBatchForm />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Billing Batches</CardTitle>
          <CardDescription>{batchTotal} shown</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Period</TableHead>
                <TableHead className="text-right">Jobs</TableHead>
                <TableHead className="text-right">Total (MMK)</TableHead>
                <TableHead>Generated</TableHead>
                <TableHead className="text-right">Export</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {batches.map((batch) => (
                <TableRow key={batch.id}>
                  <TableCell>
                    {new Date(batch.periodStart).toLocaleDateString()} – {new Date(batch.periodEnd).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-right">{batch.jobs.length}</TableCell>
                  <TableCell className="text-right">{batch.jobs.reduce((sum, j) => sum + j.amount, 0).toLocaleString()}</TableCell>
                  <TableCell>
                    {new Date(batch.generatedAt).toLocaleDateString()} by {batch.generatedBy.name}
                  </TableCell>
                  <TableCell className="text-right">
                    {batch.exportFileUrl ? (
                      <Button variant="outline" size="sm" render={<a href={batch.exportFileUrl} />}>
                        Download
                      </Button>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {batches.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No billing batches generated yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          <ListPagination
            basePath="/billing"
            searchParams={{ planQ, planStatus, planPage: String(planPage) }}
            page={batchPage}
            pageSize={PAGE_SIZE}
            total={batchTotal}
            pageParam="batchPage"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex items-center justify-between">
          <div>
            <CardTitle>Service Plans</CardTitle>
            <CardDescription>{planTotal} plans</CardDescription>
          </div>
          {canManage && <ServicePlanFormDialog trigger={<Button>New Plan</Button>} />}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form className="flex flex-wrap items-center gap-2" action="/billing">
            <Input name="planQ" defaultValue={planQ} placeholder="Search plan label…" className="max-w-xs" />
            <NativeSelect name="planStatus" defaultValue={planStatus ?? ''}>
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </NativeSelect>
            <Button type="submit" variant="outline">
              Filter
            </Button>
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Label</TableHead>
                <TableHead className="text-right">Speed</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead>Status</TableHead>
                {canManage && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {plans.map((plan) => (
                <TableRow key={plan.id}>
                  <TableCell>{plan.label}</TableCell>
                  <TableCell className="text-right">{plan.mbps} Mbps</TableCell>
                  <TableCell className="text-right">{plan.amount.toLocaleString()} MMK</TableCell>
                  <TableCell>
                    <Badge variant={plan.isActive ? 'default' : 'secondary'}>{plan.isActive ? 'Active' : 'Inactive'}</Badge>
                  </TableCell>
                  {canManage && (
                    <TableCell className="flex justify-end gap-2">
                      <ServicePlanFormDialog plan={plan} trigger={<Button variant="outline" size="sm">Edit</Button>} />
                      <ToggleActiveButton id={plan.id} isActive={plan.isActive} />
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {plans.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No service plans found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          <ListPagination
            basePath="/billing"
            searchParams={{ planQ, planStatus, batchPage: String(batchPage) }}
            page={planPage}
            pageSize={PAGE_SIZE}
            total={planTotal}
            pageParam="planPage"
          />
        </CardContent>
      </Card>
    </div>
  )
}
