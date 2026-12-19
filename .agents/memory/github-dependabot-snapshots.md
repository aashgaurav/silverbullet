---
name: GitHub Dependabot snapshots
description: How to fetch alert pages and verify vulnerability counts around pushes.
---

GitHub's Dependabot alert list uses cursor-based `before` and `after` pagination from the response `Link` header; it does not support `page`.

After a dependency push, treat the push notice as a snapshot. Re-fetch `open`, `fixed`, `dismissed`, and `auto_dismissed` states and compare `updated_at` and `fixed_at` before reconciling totals. These counts may reflect different moments or counting bases.

**Why:** A push-time vulnerability notice can lag alert-state transitions, so its total may not match the current open-alert list.

**How to apply:** After syncing dependency fixes, query the current alert states through the GitHub integration and report remaining count discrepancies rather than assuming the push notice is current.
