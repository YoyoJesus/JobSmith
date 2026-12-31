# Contributing

Thanks for helping. By participating you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Before you start

- Search existing issues and open PRs first. If a PR already covers your change, react, test it, or comment there rather than opening another.
- For a large feature, new dependency, or architectural change, open an issue and wait for the `accepted` label before building. Small fixes need no issue.
- Keep each PR to one problem. Unrelated refactors and second fixes go in their own PRs.
- Never commit real job applications, resumes, backups, personal data, or `.env` file. Use synthetic fixtures.

## Setup

```sh
npm ci
npm run dev
```

Use npm and the committed `package-lock.json`. You need Node.js 22.18 or later; CI uses version 22.

## Project rules

**Layout**

- Shared code goes in `src/lib/`, components in `src/lib/components/`, routes in `src/routes/`, and public files in `static/`.
- Unit tests sit next to the code as `*.test.ts`. Browser tests are in `e2e/`.
- SmithUI is installed from the packed file in `vendor/`. The README explains how to update it.

**Architecture**

- JobSmith is a prerendered static site. No server routes, database server, or backend.
- Jobs and attached files are stored in IndexedDB. Backup reminder dates and text not yet saved when a page closes use `localStorage`.
- `/bridge/` is the only page other sites may frame. Its allowed tools are listed in `src/lib/bridge.ts` and `vercel.json`.

**Privacy**

- Nothing the user enters leaves the browser. Browser tests fail on any request to another site.
- Restored backups and files, attached or sent through the bridge, are untrusted. Check their format, and keep the 2 MB file limit.
- Browser storage is not permanent or secure storage. Do not describe it that way.
- Keep limits and privacy claims in sync across code, tests, and the README.

**Code**

- TypeScript and Svelte 5, matching existing code.
- Keep pure logic separate from browser APIs so it can be tested in Node.
- Test input boundaries, fallbacks, and failure paths.
- Keep controls labeled and usable from the keyboard.

## Before opening a PR

All must pass:

```sh
npm test
npm run check
npm run lint
npm run build
```

CI does not run the browser tests. For changes to the interface or storage, run `npm run test:e2e` as well. Install its browsers once with `npx playwright install`.

On Windows, if `lint` flags files you did not touch (CRLF), run `npm run format` and commit only your files.

Work on a branch, never `main`. Commits are one-line [Conventional Commits](https://www.conventionalcommits.org/), with no body or footer:

```text
feat(jobs): add a stage filter
fix: restore focus after closing dialog
docs: correct the setup steps
```

Allowed types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`. CI checks this; run it locally with `node .github/scripts/check-commit-messages.mjs main HEAD`.

In the PR, describe the outcome, link the related issue if there is one, and note privacy or deployment impact.

Show that it works: how you found the problem, what you checked, and what you saw. "Tests pass" alone is not enough. UI changes need before and after screenshots, uploaded to the PR and not committed.

## After you open it

Following the rules does not guarantee a merge. If your PR is closed, address the reason and comment there, or open a focused replacement that links the old one.

## AI attribution

Leave the template's `AI assistance: no` line if you wrote the PR yourself (for issues, enter `Not AI-generated`). AI agents add their own footer instead. CI checks for one or the other.
