# Dependency audit

The GitHub Actions workflow audits the active pnpm workspace from
`pnpm-lock.yaml` on pushes to `CERT` and `main`, pull requests to `main`, and
manual runs. It prints advisory IDs, package names, severities, affected
manifests, and direct or transitive dependency paths.

New high or critical findings fail the check. The reviewed exceptions are listed
in `dependency-audit-baseline.json` by advisory ID, package, and severity. Add
an exception only after review, include a short reason, and remove it when the
finding is fixed. Audit errors and unknown report formats also fail the check.

GitHub currently reports four open alerts against
`.migration-backup/package-lock.json`. That archived manifest is not part of the
active pnpm workspace and is not included in this audit.
