# JobSmith

[JobSmith](https://jobs.toolsmith.online/) is a free job application tracker from [Toolsmith](https://www.toolsmith.online/). It shows what you are applying to, what is due next, and which resume you sent.

## What it does

- Tracks each job through Saved, Applying, Applied, Interview, Offer, and Closed.
- Lists upcoming deadlines and follow-ups, with overdue ones marked.
- Opens a job's resume in ResumeSmith, or its signature in EmailSmith, which can save it straight back to the job.
- Attaches a [ResumeSmith](https://resume.toolsmith.online) backup to a job, and keeps an unchanged copy when the job moves to Applied.
- Attaches an [EmailSmith](https://email.toolsmith.online) signature to a job.
- Exports jobs as CSV, and backs up or restores everything as JSON.

It does not read job postings, send reminders, or sync between devices. Details are typed or pasted by hand.

## Your data

Jobs and attached files are stored in your browser with IndexedDB. There is no account or server, and nothing you write is uploaded.

The hidden `/bridge/` page lets ResumeSmith and EmailSmith save straight to a job, inside your browser. It gives each tool only the job's company, role, and that tool's current file, and refuses other sites. It does not work in WebKit, the engine behind Safari. Attaching a file works everywhere.

Browser storage is not permanent. Clearing site data removes it, and some browsers delete it after a period without visits. Use **More > Backup / restore** to keep a copy.

## Develop

Use Node.js 22.18 or later.

```sh
npm ci
npm run dev
```

Before opening a pull request, run `npm test`, `npm run check`, `npm run lint`, and `npm run build`.

Browser tests run in Chromium, Firefox, and WebKit. Install the browsers once with `npx playwright install`, then run `npm run test:e2e`.

The shared interface comes from SmithUI, installed from the packed file in `vendor/`. To update it, run `npm run package` and `npm pack` in SmithUI, replace the file here, and install it again.

## Community

See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), and the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

GPL-3.0. See [LICENSE](LICENSE).
