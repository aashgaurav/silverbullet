# Dependency audit

The GitHub Actions workflow audits the active pnpm workspace from
`pnpm-lock.yaml` on pushes to `CERT` and `main`, pull requests to `main`, and
manual runs. It prints advisory IDs, package names, severities, affected
manifests, and direct or transitive dependency paths.

Any reported vulnerability fails the check, regardless of severity. There is no
exception baseline: findings must be resolved before the workspace audit passes.
Audit errors and unknown report formats also fail the check.

GitHub currently reports four open alerts against
`.migration-backup/package-lock.json`. That archived manifest is not part of the
active pnpm workspace and is not included in this audit.
