import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/dal'
import { prisma } from '@/lib/prisma'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ResolveComplaintForm } from './resolve-complaint-form'
import { StartComplaintButton } from './start-complaint-button'
import { CloseComplaintButton } from './close-complaint-button'

export default async function ComplaintDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser()
  const { id } = await params

  const complaint = await prisma.complaint.findUnique({
    where: { id },
    include: {
      job: { include: { assignedTeam: true } },
      complaintMaterials: { include: { material: true, serial: true } },
    },
  })
  if (!complaint) notFound()

  const canAct = user.role === 'ADMIN' || user.role === 'MANAGER' || (user.role === 'TEAM_LEADER' && user.teamId === complaint.job.assignedTeamId)
  const canResolve = canAct && (complaint.status === 'OPEN' || complaint.status === 'IN_PROGRESS')
  const canClose = (user.role === 'ADMIN' || user.role === 'MANAGER') && complaint.status === 'RESOLVED'

  const [quantityMaterials, serialMaterials] = canResolve
    ? await Promise.all([
        prisma.material.findMany({ where: { trackingType: 'QUANTITY', isActive: true }, orderBy: { code: 'asc' } }),
        prisma.material.findMany({ where: { trackingType: 'SERIAL', isActive: true }, orderBy: { code: 'asc' } }),
      ])
    : [[], []]

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">
          {complaint.job.workOrderNumber} <Badge variant="secondary">{complaint.status.replaceAll('_', ' ')}</Badge>
        </h1>
        <p className="text-sm text-muted-foreground">
          {complaint.job.customerName} · {complaint.job.assignedTeam?.code ?? 'Unassigned'} · Reported{' '}
          {new Date(complaint.reportedDate).toLocaleDateString()}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Complaint Details</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            <div className="whitespace-pre-wrap">{complaint.description}</div>
            {complaint.resolvedDate && (
              <div>
                <span className="text-muted-foreground">Resolved:</span> {new Date(complaint.resolvedDate).toLocaleDateString()}
              </div>
            )}
            <div className="flex gap-2 pt-2">
              {complaint.status === 'OPEN' && canAct && <StartComplaintButton id={complaint.id} />}
              {canClose && <CloseComplaintButton id={complaint.id} />}
            </div>
          </CardContent>
        </Card>

        {canResolve ? (
          <Card>
            <CardHeader>
              <CardTitle>Resolve Complaint</CardTitle>
              <CardDescription>Record materials used and any serial swap, then mark this complaint resolved.</CardDescription>
            </CardHeader>
            <CardContent>
              <ResolveComplaintForm complaintId={complaint.id} quantityMaterials={quantityMaterials} serialMaterials={serialMaterials} />
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Materials Used</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Material</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead>Serial</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {complaint.complaintMaterials.map((cm) => (
                    <TableRow key={cm.id}>
                      <TableCell className="font-mono">{cm.material.code}</TableCell>
                      <TableCell className="text-right">{cm.quantity}</TableCell>
                      <TableCell className="font-mono">{cm.serial?.serialNumber ?? '—'}</TableCell>
                    </TableRow>
                  ))}
                  {complaint.complaintMaterials.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center text-muted-foreground">
                        No materials recorded.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
