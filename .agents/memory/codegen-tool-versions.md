---
name: Code generation tool versions
description: Keep installed code generators aligned with the pnpm lockfile before regenerating clients.
---

The workspace's installed OpenAPI generator can be stale even when the manifest and lockfile specify a newer version. Running codegen with that stale binary may rewrite unrelated generated validators and client helpers.

**Why:** those unrelated output changes can remove validation details or alter generated behavior, making a focused API change unnecessarily risky.

**How to apply:** before OpenAPI codegen, compare the installed generator version with `pnpm-lock.yaml`. If they differ, synchronize dependencies from the project manifests and lockfile, then inspect the generated diff for unrelated rewrites.
