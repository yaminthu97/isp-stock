import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/dal'
import { prisma } from '@/lib/prisma'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { workOrderExtractionSchema } from '@/schemas/work-order-extraction'
import { ConfirmForm } from './confirm-form'

export default async function ReviewImportPage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser()
  const { id } = await params

  const document = await prisma.sourceDocument.findUnique({ where: { id }, include: { job: true } })
  if (!document) notFound()

  const [teams, quantityMaterials, serialMaterials, plans] = await Promise.all([
    prisma.team.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.material.findMany({ where: { trackingType: 'QUANTITY', isActive: true }, orderBy: { code: 'asc' } }),
    prisma.material.findMany({ where: { trackingType: 'SERIAL', isActive: true }, orderBy: { code: 'asc' } }),
    prisma.servicePlan.findMany({ where: { isActive: true }, orderBy: { mbps: 'asc' } }),
  ])

  const parsedExtraction = document.llmExtractedJson
    ? workOrderExtractionSchema.safeParse(JSON.parse(document.llmExtractedJson))
    : null
  const extracted = parsedExtraction?.success ? parsedExtraction.data : null

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Review Import</h1>
        <p className="text-sm text-muted-foreground">
          Check every field against the photo before confirming — this creates the job and installs the materials/serial.
        </p>
      </div>

      {document.status === 'CONFIRMED' && document.job && (
        <Alert>
          <AlertTitle>Already confirmed</AlertTitle>
          <AlertDescription>
            This document created job <span className="font-mono">{document.job.workOrderNumber}</span>.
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
          <AlertDescription>
            The AI flagged these as unclear on the photo: {extracted.lowConfidenceFields.join(', ')}
          </AlertDescription>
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
            <img src={document.fileUrl} alt="Uploaded installation form" className="w-full rounded-md border" />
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
            <CardTitle>Job Details</CardTitle>
            <CardDescription>Edit anything the AI got wrong, then confirm.</CardDescription>
          </CardHeader>
          <CardContent>
            <ConfirmForm
              sourceDocumentId={document.id}
              disabled={document.status === 'CONFIRMED'}
              extracted={extracted}
              teams={teams}
              quantityMaterials={quantityMaterials}
              serialMaterials={serialMaterials}
              plans={plans}
              lowConfidenceFields={extracted?.lowConfidenceFields ?? []}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
