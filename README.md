# JobSmith

A job application tracker for [Toolsmith](https://toolsmith.online). It shows what you are applying to, what is due next, and which resume you sent.

## What it does

- Tracks each job through Saved, Applying, Applied, Interview, Offer, and Closed.
- Lists upcoming deadlines and follow-ups, with overdue ones marked.
- Attaches a [ResumeSmith](https://resume.toolsmith.online) backup to a job, and keeps an unchanged copy when the job moves to Applied.
- Exports jobs as CSV, and backs up or restores everything as JSON.

It does not read job postings, send reminders, or sync between devices. Details are typed or pasted by hand.

## Your data

Jobs and resumes are stored in your browser with IndexedDB. There is no account or server, and nothing you write is uploaded.

Browser storage is not permanent. Clearing site data removes it, and some browsers delete it after a period without visits. Use **More > Backup / restore** to keep a copy. Edits save after a short pause, so closing the browser immediately after typing can lose the last few characters.

## Develop

Use Node.js 22.17 or later.

```sh
npm ci
npm run dev
```

Before opening a pull request, run `npm test`, `npm run check`, `npm run lint`, and `npm run build`.

The shared interface comes from SmithUI, installed from the packed file in `vendor/`. To update it, run `npm run package` and `npm pack` in SmithUI, replace the file here, and install it again.

See the [design](docs/superpowers/specs/2026-12-27-tracker-design.md) for how it works and what is planned.

## License

GPL-3.0. See [LICENSE](LICENSE).
