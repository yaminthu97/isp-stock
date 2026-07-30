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
import { NewComplaintDialog } from './new-complaint-dialog'
import { UploadComplaintDialog } from './upload-complaint-dialog'

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive'> = {
  OPEN: 'destructive',
  IN_PROGRESS: 'default',
  RESOLVED: 'secondary',
  CLOSED: 'secondary',
}

const PAGE_SIZE = 20

export default async function ComplaintsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>
}) {
  const user = await requireUser()
  const canManage = user.role === 'ADMIN' || user.role === 'MANAGER'
  const { q, status, page: pageParam } = await searchParams
  const page = Math.max(1, Number(pageParam) || 1)

  const where = {
    ...(user.role === 'TEAM_LEADER' ? { job: { assignedTeamId: user.teamId } } : {}),
    ...(status ? { status: status as 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED' } : {}),
    ...(q
      ? { job: { OR: [{ workOrderNumber: { contains: q, mode: 'insensitive' as const } }, { customerName: { contains: q, mode: 'insensitive' as const } }] } }
      : {}),
  }

  const [complaints, total] = await Promise.all([
    prisma.complaint.findMany({
      where,
      include: { job: { include: { assignedTeam: true } } },
      orderBy: { reportedDate: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.complaint.count({ where }),
  ])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Complaints</h1>
          <p className="text-sm text-muted-foreground">Repair visits against an already-completed installation.</p>
        </div>
        {canManage && (
          <div className="flex gap-2">
            <UploadComplaintDialog trigger={<Button variant="outline">Import Complaint</Button>} />
            <NewComplaintDialog trigger={<Button>New Complaint</Button>} />
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Complaints</CardTitle>
          <CardDescription>{total} shown</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 overflow-x-auto">
          <form className="flex flex-wrap items-center gap-2" action="/complaints">
            <Input name="q" defaultValue={q} placeholder="Search work order # or customer…" className="max-w-xs" />
            <NativeSelect name="status" defaultValue={status ?? ''}>
              <option value="">All statuses</option>
              <option value="OPEN">Open</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="RESOLVED">Resolved</option>
              <option value="CLOSED">Closed</option>
            </NativeSelect>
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
                <TableHead>Reported</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {complaints.map((complaint) => {
                const canOpen = canManage || (user.role === 'TEAM_LEADER' && user.teamId === complaint.job.assignedTeamId)
                return (
                  <TableRow key={complaint.id}>
                    <TableCell className="font-mono">{complaint.job.workOrderNumber}</TableCell>
                    <TableCell>{complaint.job.customerName}</TableCell>
                    <TableCell>{complaint.job.assignedTeam?.code ?? '—'}</TableCell>
                    <TableCell>{new Date(complaint.reportedDate).toLocaleDateString()}</TableCell>
                    <TableCell>
                      <Badge variant={STATUS_VARIANT[complaint.status] ?? 'secondary'}>{complaint.status.replaceAll('_', ' ')}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {canOpen && (
                        <Button variant="outline" size="sm" render={<Link href={`/complaints/${complaint.id}`} />}>
                          {complaint.status === 'RESOLVED' || complaint.status === 'CLOSED' ? 'View' : 'Open'}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
              {complaints.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground">
                    No complaints found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          <ListPagination basePath="/complaints" searchParams={{ q, status }} page={page} pageSize={PAGE_SIZE} total={total} />
        </CardContent>
      </Card>
    </div>
  )
}
