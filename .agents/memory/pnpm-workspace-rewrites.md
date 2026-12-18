---
name: pnpm workspace rewrites
description: Unexpected pnpm changes to workspace configuration during dependency installation
---

After dependency changes, inspect `pnpm-workspace.yaml` for unrelated rewrites. A package-manager run in this workspace removed explanatory security comments and normalized an existing override key, so restore unrelated edits before continuing.

**Why:** preserving release-age controls, package overrides, and the comments that explain them avoids accidental security-policy changes hidden inside routine dependency updates.

**How to apply:** after `pnpm add` or related install commands, compare `pnpm-workspace.yaml` with the prior version and keep only deliberate dependency changes.
