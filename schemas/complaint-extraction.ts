import * as z from 'zod'

// What we ask Gemini to pull off a photographed repair/complaint form —
// same shape and philosophy as workOrderExtractionSchema (free-text names,
// human review before anything is written). workOrderNumber is how the
// complaint gets matched back to the original installation Job.
export const complaintExtractionSchema = z.object({
  workOrderNumber: z.string().nullable().describe('The original installation work order number, e.g. "01HX660"'),
  customerName: z.string().nullable().describe('For cross-checking against the job — not stored separately'),
  reportedDate: z
    .string()
    .nullable()
    .describe('Date of the repair visit, as ISO 8601 YYYY-MM-DD. Myanmar forms may write dates day-first (DD.MM.YY or D-MMM-YYYY).'),
  description: z.string().nullable().describe('The issue reported / repair performed, if written on the form'),
  oldSerialNumber: z.string().nullable().describe('Serial of a faulty unit being removed, if an ONU/ONU Dual was swapped'),
  oldSerialAction: z.enum(['DAMAGED', 'LOST']).nullable().describe('Only set if oldSerialNumber is set'),
  newSerialNumber: z.string().nullable().describe('Serial of the replacement unit, if swapped'),
  materialsUsed: z.array(
    z.object({
      materialName: z.string().describe('Free-text material line as written, e.g. "Sleeve", "Drop Cable"'),
      quantity: z.number().nullable(),
      cableLengthMeters: z.number().nullable().describe('Only relevant for a Drop Cable line'),
      cableDrumNo: z
        .string()
        .nullable()
        .describe('Only for a Drop Cable line. The drum/reel ID, e.g. "CD-10" in "1424 - 1355 = 69 M(CD-10)".'),
      cableDrumMeterBefore: z
        .number()
        .nullable()
        .describe('Only for a Drop Cable line. The first (larger) number in "START - END = LENGTH".'),
      cableDrumMeterAfter: z
        .number()
        .nullable()
        .describe('Only for a Drop Cable line. The second (smaller) number in "START - END = LENGTH".'),
    })
  ),
  lowConfidenceFields: z.array(z.string()).describe('Names of the above fields that were unclear or guessed'),
  rawTranscription: z.string().describe('Best-effort plain transcription of all text visible on the form, for audit purposes'),
})

export type ComplaintExtraction = z.infer<typeof complaintExtractionSchema>
