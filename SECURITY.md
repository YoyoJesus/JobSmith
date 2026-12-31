# Security Policy

Only the latest `main` and the production deployment receive fixes.

## Reporting

Report privately through [GitHub's security advisory form](https://github.com/YoyoJesus/JobSmith/security/advisories/new), not a public issue. If the form is unavailable, use the contact options on the [maintainer's GitHub profile](https://github.com/YoyoJesus). Include the impact, reproduction steps, and affected files. Use synthetic data only.

Expect an acknowledgment within seven days. Please allow time for a fix before disclosing publicly.

## Boundaries

- JobSmith is a static app with no server routes. Jobs and attached files stay in the browser.
- Restored backups and attached files are untrusted. Both must pass a format check, and attached files have a 2 MB limit.
- Browser storage is convenience storage, not a vault.
