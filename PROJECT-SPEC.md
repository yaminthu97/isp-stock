# ISP Contractor Stock & Installation Management System

**Status:** Draft v1 — architecture & data model agreed, ready to start MVP build
**Source of truth for business rules:** `OA1 Stock List August.xlsx` (analyzed 2026-07-29) + original requirements brief
**Author context:** This document reconciles the original requirements brief against the *actual* Excel file currently in production use. Where they disagreed, the resolution is recorded inline with the reasoning, not just the decision.

---

## 1. What the real file told us (and why it matters)

The brief described the business in general terms (Router/Modem/Power Adapter, "Team A/Team B", generic transaction types). The actual file is narrower and more specific — that's good news, because it means the MVP data model can be smaller and more accurate than a generic guess would be.

Confirmed from the file:

| Question | Generic brief assumption | What the file actually shows |
|---|---|---|
| Team identity | Team A / Team B | Each team has its **own workbook** (this one is "OA1"); there's no `Team` column anywhere — team is implied by *which file you're in*. A second file (`OA2 Stock List...xlsx`) almost certainly exists with the same 8-tab structure. |
| Material catalog | ONU, Router, Modem, Power Adapter, Drop Cable, Connector, Cable Tie, PVC Pipe, Screws | Only **9 materials** exist: ONU, ONU Dual, Patch Chord UPC, Patch Chord APC, Sleeve, Sleeve Cover, Drop Cable, Pigtail, ATB Box. |
| Serial tracking | Any device type (ONU/Router/Modem/Power Adapter) | Only **ONU** units carry a serial, split into two brand-specific columns: `Huawei Serial` and `Nokia Serial`. Everything else is quantity-only. |
| Stock ledger | "Never edit stock directly, derive from transactions" (asserted, not shown) | The `Balance` tab **already behaves like a materialized ledger view**: `Balance = Opening + Issue − Sale − Complain (+ Return)`, verified arithmetically against real rows (e.g. Drop Cable: 3989 + 15977 − 16461 − 252 = 3253 ✓). This validates the event-sourced design — it's how the business already thinks, just done by hand in a spreadsheet. |
| Billing | "Every two weeks, export to ISP template" | `Payment` sheet has **two separate dates** — `File Date` and `Payment Date` — implying a job is billed (sent to ISP) before it's actually paid. This is a real workflow step the brief didn't mention. |
| Repairs / complaints | Not modeled as consuming stock | `Complain` tab **does** consume tracked materials (e.g. 252 units of Drop Cable against one material code) but isn't a "Job" in the Finish/Payment sense — it's a follow-up visit against an *already-installed* customer. |

### Decisions made (per your answers)

1. **Teams stay as `OA1` / `OA2` codes** — modeled as rows in a `Team` table (not a hardcoded enum), so a third team can be added later without a migration, even though only two exist today.
2. **Material Master is seeded with the real 9 materials** found in the file (table in §5). The brief's generic examples (Router/Modem/Power Adapter/Connector/Cable Tie/PVC Pipe/Screws) are dropped — they don't reflect actual inventory and would only add confusing unused rows.
3. **Historical data migration (4,937 Finish rows / 1,457 Payment rows / 604 Complain rows) is deferred.** The *import format* is designed now (per the brief's Imports requirement) as part of MVP, but running a full backfill of 5+ years of history is a separate, later task. MVP launches with **today's Balance sheet as Opening Stock** per team, and the old Excel files remain the historical archive until a migration is scheduled.
4. **A new transaction type, `COMPLAINT_USE`, is added** to the stock ledger (see §4) specifically for materials consumed during a complaint/repair visit. It behaves like `INSTALL` (deducts team stock, links to a serial/job) but is reportable separately, matching how the Excel `Balance` sheet already breaks "Sale" and "Complain" into distinct columns.

---

## 2. Business Model (confirmed)

```
Company Stock
   ↓ (RECEIVE / TRANSFER)
Team OA1 Stock          Team OA2 Stock
   ↓ (INSTALL)              ↓ (INSTALL)
Installation Jobs        Installation Jobs
   ↓                         ↓
Billing (bi-weekly, per ISP template)
```

Plus a side branch: **Complaints** — a follow-up visit against an existing installed job, which can also consume team stock (`COMPLAINT_USE`) and optionally swap a serial (e.g. replace a faulty ONU → old serial goes `DAMAGED`, new serial goes `INSTALLED`).

The contractor never touches a "warehouse" — `Company` is just the upstream counterparty that periodically sends stock and receives billing, never a location the app manages inventory *inside*.

---

## 3. Domain Model & Database Schema

Principles: normalized, UUID primary keys, no direct stock mutation, every quantity change is a row in `stock_transactions`, foreign keys everywhere, soft-delete only where audit history requires it (materials, teams, users) — hard rows (transactions, audit logs) are never deleted or updated.

### Core entities

```
User            — id, name, email, passwordHash, role (ADMIN|MANAGER|TEAM_LEADER|VIEWER), teamId (nullable, for Team Leader scoping), isActive
Team            — id, code (OA1|OA2|...), name, isActive
Material        — id, code (A1..A9), name, trackingType (SERIAL|QUANTITY), unit, isActive
MaterialSerial  — id, materialId, serialNumber, brand (nullable, e.g. Huawei/Nokia), status (IN_STOCK|WITH_TEAM|INSTALLED|RETURNED|DAMAGED|LOST), currentTeamId (nullable), currentJobId (nullable)
StockTransaction— id, type, materialId, serialId (nullable), quantity, fromLocationType, fromTeamId (nullable), toLocationType, toTeamId (nullable), jobId (nullable), complaintId (nullable), performedByUserId, occurredAt, note, createdAt
WorkOrder/Job   — id, workOrderNumber, customerName, phone, address, township, package, appointmentDate, notes, status (PENDING|ASSIGNED|IN_PROGRESS|COMPLETED|CANCELLED), assignedTeamId, assignedInstallerId, sourceDocumentId
JobMaterial     — id, jobId, materialId, serialId (nullable), quantity
JobPhoto        — id, jobId, fileUrl, uploadedByUserId, uploadedAt
Complaint       — id, jobId (the original installation), reportedDate, description, resolvedDate, status
ComplaintMaterial — id, complaintId, materialId, serialId (nullable), quantity
BillingBatch    — id, periodStart, periodEnd, generatedByUserId, generatedAt, exportFileUrl
BillingBatchJob — id, billingBatchId, jobId, amount
SourceDocument  — id, fileUrl, ocrText, llmExtractedJson, status (UPLOADED|EXTRACTED|CONFIRMED), uploadedByUserId
AuditLog        — id, userId, action, entityType, entityId, before, after, occurredAt
Setting         — id, key, value
```

### Why a ledger table instead of a `quantity` column

This is the one place worth pausing on trade-offs, since it's the foundation everything else sits on:

- **Pure event-sourced (compute balance on every read):** simplest, always correct, but a `SUM()` over `stock_transactions` gets slower as history grows (the real file already has ~5,000 install rows/team/multi-year — at scale this is a real cost, not hypothetical).
- **Cached balance column, updated on write:** fast reads, but risks drift if any write path forgets to update it (this is exactly the class of bug that made the Excel file necessary to replace).
- **Recommended hybrid:** `stock_transactions` is the single source of truth (immutable, insert-only). A `stock_balances` table (`materialId`, `locationType`, `teamId`, `serialId?`, `quantity`) is updated **inside the same DB transaction** as every insert into `stock_transactions`. A nightly job recomputes balances from the ledger and flags any drift (there should never be any, but this makes silent bugs visible instead of trusting the cache blindly). This gives Excel-free correctness *and* fast dashboard reads, at the cost of one extra table to keep in sync — worth it given the reporting requirements (Current Stock, Team Usage, etc. all need fast aggregate reads).

### Stock transaction types

| Type | Meaning | From → To |
|---|---|---|
| `RECEIVE` | ISP delivers stock to the contractor | Company → (opening, no prior location) |
| `TRANSFER` | Company issues to a team, or team-to-team move | Company → Team, or Team → Team |
| `INSTALL` | Material consumed on a completed job | Team → Job/Customer |
| `COMPLAINT_USE` *(new)* | Material consumed during a repair/complaint visit | Team → Complaint |
| `RETURN` | Team sends unused/faulty material back to Company | Team → Company |
| `ADJUSTMENT` | Manual correction (with required note, Admin/Manager only) | Any → Any |
| `LOST` | Stock unaccounted for | Team/Company → written off |
| `DAMAGED` | Stock physically damaged | Team/Company → written off |
| `FOUND` | Previously lost/unaccounted stock recovered | Written off → back into stock |

---

## 4. Material Master (seed data)

| Code | Name | Tracking Type | Notes |
|---|---|---|---|
| A1 | ONU | SERIAL | Brand recorded per serial: Huawei or Nokia |
| A2 | ONU Dual | SERIAL | |
| A3 | Patch Chord UPC | QUANTITY | Confirmed canonical name (not "Patch Chord 3M") |
| A4 | Patch Chord APC | QUANTITY | |
| A5 | Sleeve | QUANTITY | |
| A6 | Sleeve Cover | QUANTITY | |
| A7 | Drop Cable | QUANTITY | Tracked with a cable-length field on job materials (meters used per job) |
| A8 | Pigtail | QUANTITY | |
| A9 | ATB Box | QUANTITY | |

`Material.code` values are kept identical to the Excel codes (`A1`–`A9`) so future imports/exports map 1:1 without a lookup table.

---

## 5. Work Order Import (OCR → LLM → Review → Confirm)

Pipeline as specified in the brief, with the extraction schema locked to match what the `Finish`/`Payment` sheets actually record downstream:

```
Upload (PDF / scanned photo)
   ↓
OCR (text extraction)
   ↓
LLM structured extraction → { customerName, phone, address, township, package (Mbps plan),
                                appointmentDate, workOrderNumber, notes }
   ↓
Review screen (all fields editable, side-by-side with source image)
   ↓
Confirm → creates WorkOrder/Job (status = PENDING)
```

Edge cases to design for up front:
- OCR confidence per field should be surfaced in the review UI (low-confidence fields visually flagged) rather than silently trusting the LLM.
- Duplicate detection: same `workOrderNumber` uploaded twice should warn, not silently create a duplicate job.
- If extraction fails entirely, the user must be able to fall back to a fully manual entry form — the pipeline should never be a hard blocker to creating a job.

---

## 6. Installation Workflow

1. Manager assigns a `Job` to `Team OA1` or `Team OA2` (and optionally a specific installer).
2. Installer opens their assigned jobs (scoped by `teamId` via RBAC).
3. On-site: scan serial(s), record quantity-based materials used, upload photos, mark complete.
4. Server-side validation on submit:
   - Serial's `currentTeamId` must match the job's `assignedTeamId` (can't install a serial that isn't with your team).
   - Serial must not already be `INSTALLED` elsewhere.
   - Configured "required materials" for the job's package must be present (e.g. an ONU is mandatory; Sleeve Cover might not be).
5. On success: `INSTALL` transactions are written for every material line, the serial's status flips to `INSTALLED` with `currentJobId` set, and the job status flips to `COMPLETED`.

## 7. Complaints (repair visits)

A `Complaint` always references an existing `Job` (you can't complain about a customer who was never installed). Materials consumed during the visit are logged the same way as installation materials, but through the `COMPLAINT_USE` transaction type so billing/usage reports can separate "new install consumption" from "repair consumption" — mirroring the real `Balance` sheet's separate `Sale` and `Complain` columns. If a serial is swapped (e.g. faulty ONU replaced), the old serial's status moves to `DAMAGED`/`LOST` and the new serial moves to `INSTALLED` under the same job.

## 8. Billing Export

- Manager selects a date range (bi-weekly cadence).
- System collects all `Job`s with status `COMPLETED` and an activation date inside the range that aren't already in a prior `BillingBatch`.
- Export uses `ExcelJS` against the ISP's template — column layout should be configurable in `Settings` (not hardcoded), since ISP templates can change.
- Recording the export doesn't imply payment: `BillingBatch.generatedAt` is when the file was sent, matching the file's `File Date`. A `paymentReceivedDate` should be added at the `BillingBatchJob` level to eventually match the file's separate `Payment Date` — right now this is on the roadmap but out of MVP scope (see Open Questions).

## 9. Imports (generic mechanism)

Every import (opening stock, material list, future bulk updates) follows the same four-step flow, no exceptions:

```
Validate (schema + business rules) → Preview (diff view, nothing written yet) → Confirm → Import (writes transactions, never overwrites)
```

Opening stock import specifically writes one `RECEIVE`-type transaction per material per team, dated at go-live, using the real file's `Balance.Opening` (or `Balance.Balance`, if the intent is "start exactly where the spreadsheet left off" — this needs a decision at cutover time, see Open Questions).

---

## 10. Users & RBAC

| Role | Scope |
|---|---|
| Admin | Full access, including Settings and Audit Log |
| Manager | Assign jobs, run billing, view all teams' stock and reports |
| Team Leader | Scoped to their own team's stock, jobs, and installers |
| Viewer | Read-only across reports |

## 11. Reports (MVP)

Current Stock · Stock History · Material Usage · Team Usage · Installation History · Billing Report · Complaint Report · Serial Number History — each backed by the `stock_balances`/`stock_transactions` tables, no report computes anything the ledger doesn't already record.

---

## 12. Tech Stack

Next.js 15 (App Router) + React 19 + TypeScript (strict, no `any`) · Tailwind + shadcn/ui · TanStack Table/Query · React Hook Form + Zod · Prisma + PostgreSQL (Neon) · Auth.js · ExcelJS · Recharts · Vercel.

## 13. Project Structure (feature-based)

```
app/            dashboard, materials, stock, teams, jobs, serials, billing, reports, imports, settings
components/     shared UI (shadcn-based)
lib/            cross-cutting utilities
hooks/          client-side hooks
types/          shared TS types
schemas/        Zod schemas (one source of truth, shared client/server)
services/       business logic (stock ledger math, billing collation, OCR/LLM orchestration)
repositories/   Prisma-backed data access, one per aggregate
actions/        Server Actions — thin, call services, never contain business logic directly
prisma/         schema.prisma, migrations, seed.ts (Material Master seed from §4)
```

Layering rule: **Server Actions call Services, Services call Repositories.** No Server Action touches Prisma directly — this keeps the stock-ledger invariant ("never edit balance directly") enforceable in exactly one place (`StockService`) instead of scattered across every action that happens to touch stock.

---

## 14. MVP Build Order

1. Auth + RBAC + Settings shell
2. Team + Material Master (seed from §4)
3. Stock Transactions + `stock_balances` (the ledger — everything else depends on this being right)
4. Serial tracking (depends on #3)
5. Work Order Import (OCR/LLM pipeline can be built/tested in parallel with #3–4)
6. Job Assignment + Installation workflow
7. Complaints
8. Billing Export
9. Reports
10. Audit Log (should already exist as a side-effect of #3 onward if `AuditLog` writes are wired into the service layer from the start, rather than bolted on at the end)

---

## 15. Open Questions (not blocking MVP start, but need answers before those specific features are built)

- **Opening balance semantics:** at cutover, does Team OA1's opening stock come from the file's `Opening` column or its computed `Balance` column? These differ once the file has any history — needs a decision at import time, not now.
- **Payment reconciliation:** the file's `Payment Date` (money actually received from ISP) vs `File Date` (billing sent) isn't in the brief's Billing requirement at all. Worth a short follow-up conversation on whether tracking payment status is in scope for MVP billing or a fast-follow.
- **OA2 file structure:** assumed identical 8-tab structure to OA1 — should be confirmed against the actual OA2 file before finalizing the import mapping, rather than assumed from this one file alone.
- ~~**Patch Chord naming inconsistency**~~ — resolved: canonical name is **Patch Chord UPC**, not "Patch Chord 3M".
