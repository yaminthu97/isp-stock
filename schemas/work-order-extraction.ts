import * as z from 'zod'

// What we ask Gemini to pull off a photographed installation form. Names are
// free text on purpose — mapping a handwritten material name or team code to
// an exact Material/Team record happens in the human review step, not here.
export const workOrderExtractionSchema = z.object({
  customerName: z.string().nullable(),
  phone: z.string().nullable(),
  address: z.string().nullable().describe('Customer installation address; may be written in Burmese script'),
  township: z.string().nullable(),
  planOrPackage: z.string().nullable().describe('Service plan name or Mbps speed if no plan name is written'),
  workOrderNumber: z.string().nullable().describe('The form ID number, e.g. "01MB905"'),
  activationDate: z
    .string()
    .nullable()
    .describe(
      'Date the form was signed/activated, as ISO 8601 YYYY-MM-DD. Myanmar forms write dates DD.MM.YY (day first) — "4.5.26" means 2026-05-04.'
    ),
  teamCode: z.string().nullable().describe('The team code written in the "Team Name" field, e.g. "OA1"'),
  technicianName: z.string().nullable(),
  onuSerialNumber: z.string().nullable().describe('The ONU/router serial number'),
  onuIsDualBand: z.boolean().nullable().describe('True only if the form explicitly indicates a Dual/ONU Dual unit'),
  materialsUsed: z.array(
    z.object({
      materialName: z.string().describe('Free-text material line as written, e.g. "Patch Cord UPC (3m)", "Drop Cable"'),
      quantity: z.number().nullable(),
      cableLengthMeters: z.number().nullable().describe('Only relevant for a Drop Cable line'),
      cableDrumNo: z
        .string()
        .nullable()
        .describe(
          'Only for a Drop Cable line. The drum/reel ID in parentheses after the length, e.g. "CD-10" or "D-273" in "1899 - 1715 = 184 M(CD-10)".'
        ),
      cableDrumMeterBefore: z
        .number()
        .nullable()
        .describe('Only for a Drop Cable line. The first (larger) number in "START - END = LENGTH" on the drop cable length line.'),
      cableDrumMeterAfter: z
        .number()
        .nullable()
        .describe('Only for a Drop Cable line. The second (smaller) number in "START - END = LENGTH" on the drop cable length line.'),
    })
  ),
  installationType: z
    .enum(['NEW', 'RELOCATION_LV2', 'RENEW'])
    .nullable()
    .describe('Only set this if the form explicitly indicates a relocation or renewal; otherwise leave null (most installs are new).'),
  notes: z.string().nullable(),
  lowConfidenceFields: z.array(z.string()).describe('Names of the above fields that were unclear or guessed'),
  rawTranscription: z.string().describe('Best-effort plain transcription of all text visible on the form, for audit purposes'),
})

export type WorkOrderExtraction = z.infer<typeof workOrderExtractionSchema>
