import Link from 'next/link'
import { requireUser } from '@/lib/dal'
import { prisma } from '@/lib/prisma'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { UploadDialog } from './upload-dialog'

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive'> = {
  UPLOADED: 'secondary',
  EXTRACTED: 'default',
  CONFIRMED: 'default',
  FAILED: 'destructive',
}

export default async function ImportsPage() {
  const user = await requireUser()
  const canManage = user.role === 'ADMIN' || user.role === 'MANAGER'

  const documents = await prisma.sourceDocument.findMany({
    orderBy: { uploadedAt: 'desc' },
    take: 50,
    include: { uploadedBy: true, job: true },
  })

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Imports</h1>
          <p className="text-sm text-muted-foreground">
            Upload a photo of a completed, signed installation form — AI reads it, you review and correct, then confirm.
          </p>
        </div>
        {canManage && <UploadDialog trigger={<Button>Upload Document</Button>} />}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Uploaded Documents</CardTitle>
          <CardDescription>{documents.length} shown</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Uploaded</TableHead>
                <TableHead>By</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Job</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {documents.map((doc) => (
                <TableRow key={doc.id}>
                  <TableCell className="whitespace-nowrap text-sm">{doc.uploadedAt.toLocaleString()}</TableCell>
                  <TableCell>{doc.uploadedBy.name}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[doc.status] ?? 'secondary'}>{doc.status}</Badge>
                  </TableCell>
                  <TableCell className="font-mono">{doc.job?.workOrderNumber ?? '—'}</TableCell>
                  <TableCell className="text-right">
                    {doc.status !== 'CONFIRMED' && (
                      <Button render={<Link href={`/imports/${doc.id}`}>Review</Link>} variant="outline" size="sm" />
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {documents.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    No documents uploaded yet.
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
