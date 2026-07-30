# What This App Does

A plain-language guide to every finished workflow. For build-by-build technical detail, see [BUILD-PROGRESS.md](BUILD-PROGRESS.md).

## Who can do what

- **Admin** — everything, including Settings and user accounts.
- **Manager** — assigns jobs, runs billing, sees all teams' stock and reports.
- **Team Leader** — sees and works only their own team's stock, jobs, and complaints.
- **Viewer** — read-only, across all reports.

## Getting set up

**Teams** and **Materials** are the two lists everything else is built on. A team is one installation crew (e.g. OA1, OA2). A material is one item you track — 9 real ones today (ONU, ONU Dual, Patch Cord UPC, Patch Cord APC, Sleeve, Sleeve Cover, Drop Cable, Pigtail, ATB Box). ONU/ONU Dual are tracked by individual serial number; everything else is tracked by quantity.

## Stock

Every time material moves — received from the ISP, issued to a team, installed, lost, damaged, or returned — it's logged as one row on the **Stock** page. Current balances (how much each team has on hand) are always calculated from that log, never typed in directly, so they can't drift out of sync with reality.

## Serial Numbers

Every ONU/ONU Dual unit has its own row on the **Serials** page, so you can search a serial and see its full life story — when it came in, which team had it, which job it's installed on. Serials aren't registered ahead of time; they get entered the first time they show up on a form (see Work Order Import below).

## Work Order Import — the main way jobs get created

Most installations are recorded on a paper form after the visit is done — customer details, ONU serial, materials used, signatures. To get that into the system:

1. Upload a photo of the completed form.
2. AI (Google Gemini) reads it and fills in the fields automatically — customer name, phone, address, service plan, team, materials, ONU serial. If AI can't read it (or isn't configured), you just fill it in by hand.
3. Review every field side-by-side with the photo, fix anything the AI got wrong.
4. Confirm — this creates the job as **completed**, installs every material and the serial number, and deducts them from the team's stock, all in one step.

The Drop Cable line is special: instead of typing how many meters were used, you enter the drum's meter reading before and after the job (e.g. "1899" and "1715") — the app works out the length used (184m) itself.

## Job Assignment — for jobs sent ahead of time

Sometimes the ISP sends a work order *before* the visit happens, rather than a completed paper form after. For that:

1. A Manager creates the job and assigns it to a team.
2. The team opens their assigned jobs and, once on-site, completes it — same materials/serial entry as Work Order Import, plus photos from the visit.
3. Completing the job deducts stock and marks it done, exactly like the import flow above.

## Complaints — repair visits

A complaint always refers back to a job that's already installed. There are two ways to record one:

- **Import a photo** of the completed repair form (same AI-reads-it-for-you flow as Work Order Import) — this is how most complaints actually get recorded, since technicians fill out a paper form on-site just like installations.
- **Log one manually** by typing in the original work order number and what the issue was, then filling in materials used and resolving it once the repair is done.

If a faulty ONU gets swapped, the old one is marked damaged/lost and the replacement gets installed under the same job — both tracked separately from regular install stock usage, so you can see repair costs apart from new-install costs.

## Billing

Every two weeks (or whatever period you choose), a Manager generates a billing export: pick a date range, and the app collects every completed job in that range that hasn't already been billed, and produces a downloadable spreadsheet. Which columns appear in that spreadsheet is configurable in Settings, since the ISP's required format can change without needing a code update.

## Reports

One page with eight different views, all driven by the same underlying data — nothing here is a separate guess:

- **Current Stock** — what each team has on hand right now.
- **Stock History** — every movement, filterable by date, material, team, and type.
- **Material Usage** / **Team Usage** — how much of each material got used, split between new installs and repairs.
- **Installation History** — completed jobs in a date range.
- **Billing Report** — how much got billed, per team.
- **Complaint Report** — how many complaints, by status.
- **Serial Number Status** — how many serials are in each state (in stock, with a team, installed, damaged, etc).

## Dashboard

The first thing you see after signing in: quick counts (teams, materials, users, jobs) plus five charts — income by week, installations per week, job status breakdown, stock on hand per team, and complaints by status. Team Leaders see everything scoped to their own team.

## Finding things quickly

Every list in the app — Materials, Teams, Stock, Jobs, Complaints, Serials, Billing, Settings — has a search box and/or filter dropdowns, plus pages if the list is long. Nothing requires scrolling through hundreds of rows to find one thing.
