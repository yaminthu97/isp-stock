import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/dal'
import { prisma } from '@/lib/prisma'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { complaintExtractionSchema } from '@/schemas/complaint-extraction'
import { ConfirmComplaintImportForm } from './confirm-complaint-import-form'

export default async function ReviewComplaintImportPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser()
  const { id } = await params

  const document = await prisma.sourceDocument.findUnique({ where: { id }, include: { complaint: { include: { job: true } } } })
  if (!document) notFound()

  const [quantityMaterials, serialMaterials] = await Promise.all([
    prisma.material.findMany({ where: { trackingType: 'QUANTITY', isActive: true }, orderBy: { code: 'asc' } }),
    prisma.material.findMany({ where: { trackingType: 'SERIAL', isActive: true }, orderBy: { code: 'asc' } }),
  ])

  const parsedExtraction = document.llmExtractedJson ? complaintExtractionSchema.safeParse(JSON.parse(document.llmExtractedJson)) : null
  const extracted = parsedExtraction?.success ? parsedExtraction.data : null

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Review Complaint Import</h1>
        <p className="text-sm text-muted-foreground">
          Check every field against the photo before confirming — this creates the complaint, resolved, in one step.
        </p>
      </div>

      {document.status === 'CONFIRMED' && document.complaint && (
        <Alert>
          <AlertTitle>Already confirmed</AlertTitle>
          <AlertDescription>
            This document created a complaint against job <span className="font-mono">{document.complaint.job.workOrderNumber}</span>.
          </AlertDescription>
        </Alert>
      )}

      {document.status === 'FAILED' && (
        <Alert variant="destructive">
          <AlertTitle>AI extraction unavailable</AlertTitle>
          <AlertDescription>Enter every field manually below and confirm once it looks correct.</AlertDescription>
        </Alert>
      )}

      {extracted && extracted.lowConfidenceFields.length > 0 && (
        <Alert>
          <AlertTitle>Double-check these fields</AlertTitle>
          <AlertDescription>The AI flagged these as unclear on the photo: {extracted.lowConfidenceFields.join(', ')}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Photo</CardTitle>
            <CardDescription>
              <Badge variant="secondary">{document.status}</Badge>
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* eslint-disable-next-line @next/next/no-img-element -- same-origin authenticated file, not optimizable via next/image */}
            <img src={document.fileUrl} alt="Uploaded complaint form" className="w-full rounded-md border" />
            {extracted?.rawTranscription && (
              <details className="mt-3 text-sm text-muted-foreground">
                <summary className="cursor-pointer">AI transcription (for reference)</summary>
                <p className="mt-2 whitespace-pre-wrap">{extracted.rawTranscription}</p>
              </details>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Complaint Details</CardTitle>
            <CardDescription>Edit anything the AI got wrong, then confirm.</CardDescription>
          </CardHeader>
          <CardContent>
            <ConfirmComplaintImportForm
              sourceDocumentId={document.id}
              disabled={document.status === 'CONFIRMED'}
              extracted={extracted}
              quantityMaterials={quantityMaterials}
              serialMaterials={serialMaterials}
              lowConfidenceFields={extracted?.lowConfidenceFields ?? []}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
