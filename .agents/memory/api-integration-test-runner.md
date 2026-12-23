---
name: API integration test runner
description: Running TypeScript API tests that import workspace packages directly.
---

Use the installed TSX loader when running API integration tests from source. Node's built-in TypeScript stripping does not resolve every extensionless workspace directory import, while `tsx` may not be exposed as a package executable in the API-server workspace. Some fixture-based API tests also assume the working directory is `artifacts/api-server`.

**Why:** The direct `node --experimental-strip-types` invocation failed on an ESM directory import, and the workspace did not expose `tsx` through `pnpm exec`; loading the installed TSX module resolved both issues without changing project dependencies.

**How to apply:** Check the lockfile's TSX version, then invoke Node with that installed package's `dist/loader.mjs` through `--import` and pass the test file to `--test`. Run fixture-based portability tests from `artifacts/api-server` so their project-root-relative asset paths resolve correctly.
