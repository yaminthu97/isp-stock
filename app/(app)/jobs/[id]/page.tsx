import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/dal'
import { prisma } from '@/lib/prisma'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { CompleteJobForm } from './complete-job-form'
import { StartJobButton } from './start-job-button'

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser()
  const { id } = await params

  const job = await prisma.job.findUnique({
    where: { id },
    include: {
      assignedTeam: true,
      assignedInstaller: true,
      servicePlan: true,
      jobMaterials: { include: { material: true, serial: true } },
      photos: true,
    },
  })
  if (!job) notFound()

  const canAct = user.role === 'ADMIN' || user.role === 'MANAGER' || (user.role === 'TEAM_LEADER' && user.teamId === job.assignedTeamId)
  const canComplete = canAct && (job.status === 'ASSIGNED' || job.status === 'IN_PROGRESS')

  const [quantityMaterials, serialMaterials] = canComplete
    ? await Promise.all([
        prisma.material.findMany({ where: { trackingType: 'QUANTITY', isActive: true }, orderBy: { code: 'asc' } }),
        prisma.material.findMany({ where: { trackingType: 'SERIAL', isActive: true }, orderBy: { code: 'asc' } }),
      ])
    : [[], []]

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">
          {job.workOrderNumber} <Badge variant="secondary">{job.status.replaceAll('_', ' ')}</Badge>
        </h1>
        <p className="text-sm text-muted-foreground">
          {job.customerName} · {job.assignedTeam?.code ?? 'Unassigned'}
          {job.assignedInstaller ? ` · ${job.assignedInstaller.name}` : ''}
        </p>
      </div>

      {job.status === 'PENDING' && (
        <Alert>
          <AlertTitle>Not yet assigned</AlertTitle>
          <AlertDescription>A Manager needs to assign this job to a team before it can be completed.</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Job Details</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            <div>
              <span className="text-muted-foreground">Phone:</span> {job.phone ?? '—'}
            </div>
            <div>
              <span className="text-muted-foreground">Address:</span> {job.address ?? '—'} {job.township ? `(${job.township})` : ''}
            </div>
            <div>
              <span className="text-muted-foreground">Package:</span> {job.package ?? '—'}
              {job.amount != null ? ` — ${job.amount.toLocaleString()} MMK` : ''}
            </div>
            <div>
              <span className="text-muted-foreground">Installation Type:</span> {job.installationType?.replaceAll('_', ' ') ?? '—'}
            </div>
            <div>
              <span className="text-muted-foreground">Appointment:</span>{' '}
              {job.appointmentDate ? new Date(job.appointmentDate).toLocaleDateString() : '—'}
            </div>
            {job.notes && (
              <div>
                <span className="text-muted-foreground">Notes:</span> <span className="whitespace-pre-wrap">{job.notes}</span>
              </div>
            )}
            {job.status === 'ASSIGNED' && canAct && <StartJobButton id={job.id} />}
          </CardContent>
        </Card>

        {canComplete ? (
          <Card>
            <CardHeader>
              <CardTitle>Complete Installation</CardTitle>
              <CardDescription>Record materials used, the ONU serial, and upload photos, then mark this job complete.</CardDescription>
            </CardHeader>
            <CardContent>
              <CompleteJobForm jobId={job.id} quantityMaterials={quantityMaterials} serialMaterials={serialMaterials} />
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Installation Record</CardTitle>
              <CardDescription>{job.status === 'COMPLETED' ? 'Completed' : 'Read-only'}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Material</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead>Serial</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {job.jobMaterials.map((jm) => (
                    <TableRow key={jm.id}>
                      <TableCell className="font-mono">{jm.material.code}</TableCell>
                      <TableCell className="text-right">{jm.quantity}</TableCell>
                      <TableCell className="font-mono">{jm.serial?.serialNumber ?? '—'}</TableCell>
                    </TableRow>
                  ))}
                  {job.jobMaterials.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center text-muted-foreground">
                        No materials recorded.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>

              {job.photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {job.photos.map((photo) => (
                    // eslint-disable-next-line @next/next/no-img-element -- same-origin authenticated file, not optimizable via next/image
                    <img key={photo.id} src={photo.fileUrl} alt="Installation photo" className="rounded-md border" />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
