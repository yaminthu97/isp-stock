import 'server-only'
import { GoogleGenAI } from '@google/genai'
import * as z from 'zod'
import { workOrderExtractionSchema, type WorkOrderExtraction } from '@/schemas/work-order-extraction'
import { complaintExtractionSchema, type ComplaintExtraction } from '@/schemas/complaint-extraction'

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'

const WORK_ORDER_PROMPT = `This photo is of a completed Fiber Installation and Activation Form used by a Myanmar ISP contractor. It is filled out on-site after an installation and may be handwritten, printed, or a mix of both, and may mix English and Burmese text.

Read the form carefully and extract the fields in the schema. Notes:
- Dates on these forms are written DD.MM.YY (day first) — e.g. "4.5.26" means 2026-05-04. Convert to ISO 8601 (YYYY-MM-DD).
- The "Team Name" field holds a short internal team code (e.g. "OA1"), not the ISP's own company name printed in the letterhead.
- List every material/accessory line item you can find in the installation/network section (patch cords, sleeve, ATB box, drop cable, pigtail, etc.) with its quantity as written, even if you're not fully sure of the material name.
- The "Drop cable length (m)" line is written as "START - END = LENGTH M(DRUM_ID)", e.g. "1899 - 1715 = 184 M(CD-10)" — a running meter counter on a physical cable drum, read before and after this job (it counts down, so START > END), followed by the resulting length and which drum it came from. For the Drop Cable line only, fill cableDrumMeterBefore/cableDrumMeterAfter/cableDrumNo/cableLengthMeters from this — all four values are usually present together.
- If a field is missing, illegible, or you are guessing, leave it null (or omit it from materialsUsed) and add its name to lowConfidenceFields.
- rawTranscription should be your best-effort transcription of everything readable on the form, for a human reviewer to double-check your structured answer against.`

const COMPLAINT_PROMPT = `This photo is of a completed Repair/Complaint Visit Form used by a Myanmar ISP contractor — a follow-up visit against a customer who was already installed. It is filled out on-site and may be handwritten, printed, or a mix of both, and may mix English and Burmese text.

Read the form carefully and extract the fields in the schema. Notes:
- workOrderNumber refers back to the *original installation*'s work order number (e.g. "01HX660") — this is how the visit gets matched to that customer.
- Dates may be written DD.MM.YY, D-MMM-YYYY, or similar — convert to ISO 8601 (YYYY-MM-DD).
- List every material line item consumed during this visit, same conventions as an installation form. The "Drop cable length (m)" line follows the same "START - END = LENGTH M(DRUM_ID)" format, e.g. "1424 - 1355 = 69 M(CD-10)" — fill cableDrumMeterBefore/cableDrumMeterAfter/cableDrumNo/cableLengthMeters from it.
- oldSerialNumber/oldSerialAction/newSerialNumber only apply if an ONU/ONU Dual was physically swapped out during the visit — leave all three null otherwise.
- If a field is missing, illegible, or you are guessing, leave it null (or omit it from materialsUsed) and add its name to lowConfidenceFields.
- rawTranscription should be your best-effort transcription of everything readable on the form, for a human reviewer to double-check your structured answer against.`

async function extractFromImage<T>(imageBytes: Buffer, mimeType: string, prompt: string, schema: z.ZodType<T>, label: string): Promise<T | null> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    console.warn('GEMINI_API_KEY is not set — skipping AI extraction, falling back to manual entry.')
    return null
  }

  try {
    const ai = new GoogleGenAI({ apiKey })
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: [
        { text: prompt },
        { inlineData: { mimeType, data: imageBytes.toString('base64') } },
      ],
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: z.toJSONSchema(schema),
      },
    })

    const text = response.text
    if (!text) {
      console.error(`Gemini returned no text content for ${label} extraction.`)
      return null
    }

    const parsed = schema.safeParse(JSON.parse(text))
    if (!parsed.success) {
      console.error(`Gemini extraction did not match the expected ${label} schema:`, parsed.error)
      return null
    }
    return parsed.data
  } catch (error) {
    console.error(`${label} extraction failed:`, error)
    return null
  }
}

export function extractWorkOrderFromImage(imageBytes: Buffer, mimeType: string): Promise<WorkOrderExtraction | null> {
  return extractFromImage(imageBytes, mimeType, WORK_ORDER_PROMPT, workOrderExtractionSchema, 'work order')
}

export function extractComplaintFromImage(imageBytes: Buffer, mimeType: string): Promise<ComplaintExtraction | null> {
  return extractFromImage(imageBytes, mimeType, COMPLAINT_PROMPT, complaintExtractionSchema, 'complaint')
}
