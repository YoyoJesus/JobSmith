# JobSmith tracker design

Date: 2026-12-27
Status: approved 2026-12-27

Items marked **(call)** were proposed while writing this up, and approved with the rest of the design.

## Why

Toolsmith already has tools that help with a job search, but nothing connects them. JobSmith tracks where someone is in each application and brings the other tools in where they help, starting with the resume builder. It should answer three questions: what am I applying to, what needs doing next, and which resume did I send?

## Goals

- Track each job from saved to closed.
- Make upcoming deadlines and follow-ups easy to see.
- Keep an unchanged copy of the resume that was sent.
- Keep all data in the user's browser, with exports they own.
- Cost nothing to run beyond static hosting.
- Leave a clean place for the ResumeSmith link to plug in.

## Non-goals

- Scraping job boards or fetching details from a posting link.
- Accounts, a server, or a database.
- Email or push reminders. Dates only show up in the app.
- AI features.
- CSV import, custom stages, or analytics on the job search.

It has failed if it loses someone's data without warning, sends job data to us, or takes more upkeep than a spreadsheet.

## Whole project

Each phase is useful without the next. This document covers phase 1 only.

1. **Tracker** (this document)
2. **Bridge and ResumeSmith extension:** open and save a job's resume directly in ResumeSmith
3. **Google Sheets backup:** optional, holds the job list but not full resumes
4. **Email signature and business card links,** if they prove useful

Before phase 2, a throwaway test must show the bridge working in Chrome, Firefox, and Safari. ResumeSmith sends `Cross-Origin-Embedder-Policy: require-corp`, so the test must include the matching headers on the bridge page.

## Approaches for linking the tools

Tools on different subdomains cannot read each other's browser storage. The live resume, email, and card sites also send `Cross-Origin-Opener-Policy: same-origin`, which blocks messages between tabs on different subdomains.

| Approach | Trade-off |
| --- | --- |
| **A. Shared bridge (picked)** | The tracker hosts a small hidden page that approved tools embed. Security headers on the other tools stay, and saving works with the tracker tab closed. Needs strict checks on who is asking. |
| B. Messages between tabs | No hidden page, but every linked tool must loosen its header, and closing the tracker tab breaks saving. |
| C. Backup files | Works with ResumeSmith today, but the user moves files by hand. |

A was picked on the condition that it stays free to run. It does: it is a static page using browser storage. A will pass the same backup JSON as C, and C stays as the manual fallback. Phase 1 ships C.

## What the user sees

Wide screens show the list beside the selected job. Phones show the list, then the job on its own screen.

```text
JobSmith                      [More v]  [Add job]

Next up
  Jan 4   Acme, Backend Intern     Deadline
  Jan 9   Initech, Web Developer   Follow up

Applying (1)
  Acme       Backend Intern        Deadline Jan 4
Applied (1)
  Initech    Web Developer         Follow up Jan 9
Saved (0)   Interview (0)   Offer (0)   Closed (0)
```

```text
Acme, Backend Intern                       [Delete]
Stage      [Applying v]
Posting    LinkedIn   https://...
Deadline   [2027-01-04]    Follow up [          ]
Applied    [          ]
Notes      [                                    ]
Job description   [                             ]

Resume     acme-backend.json   [Download] [Replace]
Sent copy  None yet. Saved when you move to Applied.
```

### Adding a job

1. **Add job** opens a blank form in the details panel, or on its own screen on a phone.
2. Company and role are required. Posting link, stage, deadline, follow-up date, notes, and job description are optional. Stage starts at Saved.
3. **Save job** stores it, adds it to the list, and opens its details. **Cancel** discards the form, and confirms first if anything was entered.
4. After that, edits save automatically. Resumes are attached from the job's details.

A job added directly at Applied, Interview, or Offer gets `appliedOn` filled in like any other. It has no sent copy until the user attaches a resume and saves it as one.

### Posting links

The user pastes a link and types the details. JobSmith never loads the page, so there is no autofill. The source label comes only from the link's hostname:

- `linkedin.com`, `joinhandshake.com`, and `indeed.com`, including their subdomains, show as LinkedIn, Handshake, and Indeed.
- Anything else shows its hostname without `www.`.

Match the whole domain or a real subdomain, so `linkedin.com.example.net` does not show as LinkedIn. The label is worked out when shown, not stored.

Postings are often taken down, so the form suggests pasting the text into Job description to keep a copy.

### Everyday use

- **Stages:** Saved, Applying, Applied, Interview, Offer, Closed. Any job can move to any stage using a labeled select.
- **Next up (call):** jobs that are not Closed, sorted by date, with overdue dates labeled in text. Deadlines show only in Saved and Applying.
- **Edits save automatically.** The page shows "Saved" only after the write succeeds.
- **Deleting a job** asks for confirmation and removes its resumes too.
- **First visit** shows a short explanation, an Add job button, and a note that data stays in this browser.

## Look and feel

JobSmith should look like part of the same family as ResumeSmith, EmailSmith, CardSmith, and ProjectSmith. Start from ResumeSmith's styles and components instead of designing new ones:

- **Header:** white bar with the JobSmith name on the left, then the **More** menu and one blue primary button, **Add job**, on the right. CSV export, backup and restore, delete all data, and show or hide footer live in More, with the same **Your data** group.
- **Page:** light gray background with white panels, side by side on wide screens. The job list takes the place of the edit form, and job details take the place of the preview.
- **Forms:** the shared `.editor-form` styles for headings, cards, empty states, field grids, and quiet secondary actions.
- **Buttons and dialogs:** the shared primary, secondary, and danger buttons, and the same style of confirmation dialog as Delete saved data.
- **Footer:** the same collapsible footer, without the O*NET attribution.

New visual pieces are limited to what the other tools lack: stage groups and the Next up list. Both use the existing cards, type sizes, and colors.

SmithUI, a private repository of the shared Toolsmith components, is being built separately. JobSmith should use it if it is ready and installs cleanly on Vercel. Otherwise, copy the styles as the other tools do today.

## Data

```ts
type Stage = 'saved' | 'applying' | 'applied' | 'interview' | 'offer' | 'closed';

interface Job {
	id: string; // crypto.randomUUID()
	company: string; // required
	role: string; // required
	link: string;
	stage: Stage;
	deadline: string; // YYYY-MM-DD or ''
	followUp: string; // YYYY-MM-DD or ''
	appliedOn: string; // YYYY-MM-DD or ''
	notes: string;
	description: string; // pasted posting text
	updatedAt: string; // ISO timestamp
}

interface JobDocument {
	jobId: string;
	tool: 'resume';
	kind: 'working' | 'sent';
	name: string;
	content: string; // backup JSON, stored exactly as received
	savedAt: string; // ISO timestamp
}
```

Dates without a time are compared as local calendar dates, so they do not shift by time zone. `appliedOn` **(call)** fills in the first time a job reaches Applied, and can be edited.

**Storage (call):** IndexedDB, with a `jobs` store keyed by `id` and a `documents` store keyed by `[jobId, tool, kind]`. The other tools use `localStorage`, but its limit is roughly 5 MB per site and a single ResumeSmith backup can be up to 2 MB. IndexedDB also saves one job at a time, so two open tabs do not overwrite the whole list. Tabs tell each other about changes with `BroadcastChannel`. If two tabs edit the same job, the last save wins.

## Resumes and the sent copy

- A user can attach a ResumeSmith backup file to a job. JobSmith checks that it is 2 MB or less, is valid JSON, and has `format: "resumesmith-backup"`. ResumeSmith still does the full validation when it opens the file.
- Moving a job from Saved or Applying to Applied, Interview, or Offer copies the working resume to the sent copy, in the same transaction as the stage change.
- Later edits change only the working resume. Moving the job back does not remove the sent copy.
- An existing sent copy is never replaced automatically. **Save current resume as sent copy (call)** does it on request and confirms first. It also covers resumes attached after applying.
- Both copies can be downloaded and opened with ResumeSmith's restore feature.

## Export, backup, and restore

- **CSV:** one row per job with company, role, link, stage, deadline, follow-up date, applied date, and notes. Job descriptions and resumes are not included. Quotes, commas, and line breaks are escaped. Cells that a spreadsheet could run as a formula are prefixed with an apostrophe.
- **Backup:** one JSON file with `format: "jobsmith-backup"`, `version: 1`, all jobs, and all resumes.
- **Restore:** validates the whole file first, shows how many jobs it contains, and confirms before replacing current data. It runs in one transaction, so a failure leaves current data as it was.
- **Delete all data:** available in the More menu, with confirmation.

## Protecting data

Browser storage is not permanent. Clearing site data removes it, and Safari can delete a site's stored data after a period without visits. The app will:

- Ask the browser for persistent storage after the first job is added. The browser may refuse.
- Show when the last backup was made, and say so when jobs have changed since.
- Explain the risk in plain language in the backup dialog.

If storage is blocked, full, or unreadable, show a clear message, keep unsaved text on screen, and never overwrite data that could not be read.

## Security and privacy

- Posting links accept only `http:` and `https:`, and open with `rel="noopener noreferrer"`.
- Notes, job descriptions, and imported text are always shown as text, never as HTML.
- No job or resume data leaves the browser.
- Send the same headers as EmailSmith, including `Cross-Origin-Opener-Policy: same-origin` and `frame-ancestors 'none'`. In phase 2, only the bridge page will allow framing, and only by named tools.

## Build

- SvelteKit with Svelte 5 runes, TypeScript, TailwindCSS, Vitest, and Prettier at 120 characters.
- Static adapter, deployed to Vercel at `jobs.toolsmith.online` **(call)**.
- npm, like the other Toolsmith tools **(call)**.
- No runtime dependency for IndexedDB. `fake-indexeddb` is a test-only dependency **(call)**.
- Usable by keyboard, with labeled controls, visible focus, and reduced motion respected.

Suggested parts, each testable without the others:

| Part | Does |
| --- | --- |
| `job.ts` | Types, validation, stage changes, source labels, and Next up order |
| `db.ts` | IndexedDB reads, writes, and transactions |
| `backup.ts` | Backup and restore format |
| `csv.ts` | CSV export |
| Components | Header, footer, job list, job details, and backup and delete dialogs |

The builder decides component boundaries, exact wording, and visual details that Look and feel does not settle.

## Tests

- Stage changes create a sent copy once, and later edits leave it unchanged.
- Deleting a job deletes its resumes.
- A failed restore leaves existing data unchanged.
- Backup and restore return the same data.
- CSV handles quotes, line breaks, and formula-like text.
- Source labels handle subdomains, lookalike domains, and unknown sites.
- Unsafe links and invalid resume files are rejected.
- Next up sorts correctly and handles overdue dates.
- Manual checks at desktop and phone widths, by keyboard, and with two tabs open.

## Done when

A user can add a job, attach a resume, move it to Applied, edit the working resume, and still download the version they sent. They can then back up, delete everything, restore, and get it all back.

After launch, the hub repository needs a tool card and a homepage test update. That is a separate PR.
