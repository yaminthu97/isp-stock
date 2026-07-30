import Link from 'next/link'
import { requireUser } from '@/lib/dal'
import { prisma } from '@/lib/prisma'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ListPagination } from '@/components/list-pagination'
import { JobFormDialog } from './job-form-dialog'
import { AssignJobDialog } from './assign-job-dialog'
import { CancelJobButton } from './cancel-job-button'

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive'> = {
  PENDING: 'secondary',
  ASSIGNED: 'default',
  IN_PROGRESS: 'default',
  COMPLETED: 'secondary',
  CANCELLED: 'destructive',
}

const PAGE_SIZE = 20

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; teamId?: string; page?: string }>
}) {
  const user = await requireUser()
  const canManage = user.role === 'ADMIN' || user.role === 'MANAGER'
  const { q, status, teamId, page: pageParam } = await searchParams
  const page = Math.max(1, Number(pageParam) || 1)

  const where = {
    ...(user.role === 'TEAM_LEADER' ? { assignedTeamId: user.teamId } : teamId ? { assignedTeamId: teamId } : {}),
    ...(status ? { status: status as 'PENDING' | 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' } : {}),
    ...(q
      ? { OR: [{ workOrderNumber: { contains: q, mode: 'insensitive' as const } }, { customerName: { contains: q, mode: 'insensitive' as const } }] }
      : {}),
  }

  const [jobs, total, teams, installers, plans] = await Promise.all([
    prisma.job.findMany({
      where,
      include: { assignedTeam: true, assignedInstaller: true },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.job.count({ where }),
    prisma.team.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.user.findMany({ where: { isActive: true, teamId: { not: null } }, orderBy: { name: 'asc' } }),
    prisma.servicePlan.findMany({ where: { isActive: true }, orderBy: { mbps: 'asc' } }),
  ])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Jobs</h1>
          <p className="text-sm text-muted-foreground">
            Work orders sent ahead of installation — assign to a team, then the team completes it on-site.
          </p>
        </div>
        {canManage && <JobFormDialog teams={teams} installers={installers} plans={plans} trigger={<Button>New Job</Button>} />}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Jobs</CardTitle>
          <CardDescription>{total} shown</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 overflow-x-auto">
          <form className="flex flex-wrap items-center gap-2" action="/jobs">
            <Input name="q" defaultValue={q} placeholder="Search work order # or customer…" className="max-w-xs" />
            <NativeSelect name="status" defaultValue={status ?? ''}>
              <option value="">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="ASSIGNED">Assigned</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </NativeSelect>
            {!user.teamId && (
              <NativeSelect name="teamId" defaultValue={teamId ?? ''}>
                <option value="">All teams</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code}
                  </option>
                ))}
              </NativeSelect>
            )}
            <Button type="submit" variant="outline">
              Filter
            </Button>
          </form>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Work Order #</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Team</TableHead>
                <TableHead>Installer</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {jobs.map((job) => {
                const canOpen = canManage || (user.role === 'TEAM_LEADER' && user.teamId === job.assignedTeamId)
                const canAssign = canManage && (job.status === 'PENDING' || job.status === 'ASSIGNED')
                const canCancel = canManage && job.status !== 'COMPLETED' && job.status !== 'CANCELLED'

                return (
                  <TableRow key={job.id}>
                    <TableCell className="font-mono">{job.workOrderNumber}</TableCell>
                    <TableCell>{job.customerName}</TableCell>
                    <TableCell>{job.assignedTeam?.code ?? '—'}</TableCell>
                    <TableCell>{job.assignedInstaller?.name ?? '—'}</TableCell>
                    <TableCell>
                      <Badge variant={STATUS_VARIANT[job.status] ?? 'secondary'}>{job.status.replaceAll('_', ' ')}</Badge>
                    </TableCell>
                    <TableCell className="flex justify-end gap-2">
                      {canOpen && (job.status === 'ASSIGNED' || job.status === 'IN_PROGRESS') && (
                        <Button variant="outline" size="sm" render={<Link href={`/jobs/${job.id}`} />}>
                          {job.status === 'IN_PROGRESS' ? 'Continue' : 'Open'}
                        </Button>
                      )}
                      {(job.status === 'COMPLETED' || job.status === 'CANCELLED') && (
                        <Button variant="ghost" size="sm" render={<Link href={`/jobs/${job.id}`} />}>
                          View
                        </Button>
                      )}
                      {canAssign && (
                        <AssignJobDialog
                          job={{ id: job.id, assignedTeamId: job.assignedTeamId, assignedInstallerId: job.assignedInstallerId }}
                          teams={teams}
                          installers={installers}
                          trigger={
                            <Button variant="outline" size="sm">
                              {job.status === 'PENDING' ? 'Assign' : 'Reassign'}
                            </Button>
                          }
                        />
                      )}
                      {canCancel && <CancelJobButton id={job.id} />}
                    </TableCell>
                  </TableRow>
                )
              })}
              {jobs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    No jobs found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          <ListPagination basePath="/jobs" searchParams={{ q, status, teamId }} page={page} pageSize={PAGE_SIZE} total={total} />
        </CardContent>
      </Card>
    </div>
  )
}
