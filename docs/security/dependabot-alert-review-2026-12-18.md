# Dependabot alert review — 2026-12-18

Repository: https://github.com/aashgaurav/silverbullet
Inventory source: connected GitHub API, state=open, all cursor pages retrieved (5 pages). Total: **437 open alerts**.

## Inventory breakdown

Severity: critical 27, high 222, medium 147, low 41.
Manifest: .migration-backup/package-lock.json 252; pnpm-lock.yaml 184; artifacts/api-server/package.json 1.
Relationship: transitive 388; direct 37; inconclusive 12.
Scope: runtime 389; development 48.
There are **70 packages** and 320 distinct GHSA identifiers. The CSV contains all alert records, ranges, patched versions, manifests and dependency relationships.

## Package grouping

| Package | Alerts | Critical | High | Medium | Low | Manifest | Relationship |
|---|---:|---:|---:|---:|---:|---|---|
| node-forge | 51 | 0 | 22 | 15 | 14 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| next | 35 | 3 | 13 | 17 | 2 | .migration-backup/package-lock.json | direct |
| brace-expansion | 34 | 0 | 25 | 7 | 2 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| axios | 24 | 0 | 9 | 14 | 1 | .migration-backup/package-lock.json | transitive |
| @xmldom/xmldom | 23 | 0 | 19 | 4 | 0 | pnpm-lock.yaml | transitive |
| fast-uri | 23 | 0 | 15 | 4 | 4 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| tar | 20 | 0 | 19 | 1 | 0 | pnpm-lock.yaml | transitive |
| protobufjs | 14 | 1 | 5 | 7 | 1 | .migration-backup/package-lock.json | transitive |
| orval | 12 | 11 | 1 | 0 | 0 | pnpm-lock.yaml | inconclusive |
| handlebars | 11 | 3 | 4 | 3 | 1 | .migration-backup/package-lock.json | transitive |
| js-yaml | 11 | 0 | 8 | 3 | 0 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| undici | 11 | 0 | 4 | 6 | 1 | pnpm-lock.yaml | transitive |
| minimatch | 10 | 0 | 6 | 4 | 0 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| websocket-driver | 10 | 2 | 7 | 1 | 0 | .migration-backup/package-lock.json | transitive |
| qs | 9 | 0 | 0 | 8 | 1 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| @grpc/grpc-js | 8 | 0 | 6 | 0 | 2 | .migration-backup/package-lock.json | transitive |
| fast-xml-parser | 8 | 1 | 2 | 3 | 2 | .migration-backup/package-lock.json | transitive |
| postcss | 8 | 0 | 4 | 4 | 0 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| vite | 8 | 1 | 1 | 5 | 1 | pnpm-lock.yaml | transitive |
| cross-spawn | 6 | 2 | 4 | 0 | 0 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| glob | 6 | 0 | 1 | 5 | 0 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| @modelcontextprotocol/sdk | 5 | 0 | 3 | 2 | 0 | .migration-backup/package-lock.json | transitive |
| adm-zip | 5 | 0 | 3 | 2 | 0 | .migration-backup/package-lock.json | transitive |
| markdown-it | 5 | 0 | 2 | 2 | 1 | pnpm-lock.yaml | transitive |
| nanoid | 5 | 0 | 5 | 0 | 0 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| body-parser | 4 | 0 | 2 | 0 | 2 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| @fastify/busboy | 3 | 0 | 2 | 1 | 0 | .migration-backup/package-lock.json | transitive |
| css-what | 3 | 0 | 0 | 3 | 0 | pnpm-lock.yaml | transitive |
| postcss-selector-parser | 3 | 0 | 0 | 2 | 1 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| semver | 3 | 0 | 0 | 3 | 0 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| sharp | 3 | 0 | 3 | 0 | 0 | .migration-backup/package-lock.json | transitive |
| ws | 3 | 0 | 3 | 0 | 0 | pnpm-lock.yaml | transitive |
| browserslist | 2 | 0 | 2 | 0 | 0 | pnpm-lock.yaml | transitive |
| decode-uri-component | 2 | 0 | 1 | 1 | 0 | pnpm-lock.yaml | transitive |
| esbuild | 2 | 0 | 0 | 0 | 2 | pnpm-lock.yaml; artifacts/api-server/package.json | transitive; direct |
| extract-zip | 2 | 0 | 2 | 0 | 0 | .migration-backup/package-lock.json | transitive |
| form-data | 2 | 0 | 2 | 0 | 0 | .migration-backup/package-lock.json | transitive |
| image-size | 2 | 0 | 2 | 0 | 0 | pnpm-lock.yaml | transitive |
| jws | 2 | 0 | 2 | 0 | 0 | .migration-backup/package-lock.json | transitive |
| linkify-it | 2 | 0 | 2 | 0 | 0 | pnpm-lock.yaml | transitive |
| lodash | 2 | 0 | 1 | 1 | 0 | .migration-backup/package-lock.json | transitive |
| picomatch | 2 | 0 | 1 | 1 | 0 | .migration-backup/package-lock.json | transitive |
| proxy-addr | 2 | 2 | 0 | 0 | 0 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| source-map-js | 2 | 0 | 2 | 0 | 0 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| tmp | 2 | 0 | 1 | 0 | 1 | .migration-backup/package-lock.json | transitive |
| uuid | 2 | 0 | 0 | 2 | 0 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| zod | 2 | 0 | 2 | 0 | 0 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive; direct |
| @babel/core | 1 | 0 | 0 | 0 | 1 | pnpm-lock.yaml | transitive |
| @opentelemetry/core | 1 | 0 | 0 | 1 | 0 | .migration-backup/package-lock.json | transitive |
| @opentelemetry/instrumentation-cassandra-driver | 1 | 0 | 0 | 1 | 0 | .migration-backup/package-lock.json | transitive |
| @opentelemetry/instrumentation-knex | 1 | 0 | 0 | 1 | 0 | .migration-backup/package-lock.json | transitive |
| @opentelemetry/instrumentation-mongoose | 1 | 0 | 0 | 1 | 0 | .migration-backup/package-lock.json | transitive |
| @opentelemetry/instrumentation-mysql | 1 | 0 | 0 | 1 | 0 | .migration-backup/package-lock.json | transitive |
| @opentelemetry/instrumentation-mysql2 | 1 | 0 | 0 | 1 | 0 | .migration-backup/package-lock.json | transitive |
| @opentelemetry/instrumentation-pg | 1 | 0 | 0 | 1 | 0 | .migration-backup/package-lock.json | transitive |
| @opentelemetry/instrumentation-tedious | 1 | 0 | 0 | 1 | 0 | .migration-backup/package-lock.json | transitive |
| @opentelemetry/propagator-jaeger | 1 | 0 | 1 | 0 | 0 | .migration-backup/package-lock.json | transitive |
| @protobufjs/utf8 | 1 | 0 | 0 | 1 | 0 | .migration-backup/package-lock.json | transitive |
| @tootallnate/once | 1 | 0 | 0 | 0 | 1 | .migration-backup/package-lock.json | transitive |
| @trpc/server | 1 | 0 | 1 | 0 | 0 | .migration-backup/package-lock.json | transitive |
| ajv | 1 | 0 | 0 | 1 | 0 | .migration-backup/package-lock.json | transitive |
| baseline-browser-mapping | 1 | 0 | 0 | 1 | 0 | pnpm-lock.yaml | transitive |
| compression | 1 | 0 | 1 | 0 | 0 | pnpm-lock.yaml | transitive |
| fast-copy | 1 | 0 | 0 | 1 | 0 | pnpm-lock.yaml | transitive |
| follow-redirects | 1 | 0 | 0 | 1 | 0 | .migration-backup/package-lock.json | transitive |
| json-2-csv | 1 | 0 | 0 | 1 | 0 | .migration-backup/package-lock.json | transitive |
| path-to-regexp | 1 | 0 | 1 | 0 | 0 | .migration-backup/package-lock.json | transitive |
| shell-quote | 1 | 1 | 0 | 0 | 0 | pnpm-lock.yaml | transitive |
| terser | 1 | 0 | 0 | 1 | 0 | pnpm-lock.yaml | transitive |
| yaml | 1 | 0 | 0 | 1 | 0 | .migration-backup/package-lock.json | transitive |

## Prioritized work

Local lockfile comparison: **36 alert rows still match vulnerable versions** (0 critical, 23 high, 13 medium, 0 low); **322** rows have patched versions in the current tree; **79** have no matching package in current lockfiles. Missing entries are not dismissed; GitHub should reconcile them after updated manifests reach the default branch.

### Remaining vulnerable packages

| Package | Alerts | Severity mix | Current versions | Patched versions | Manifest | Dependency type |
|---|---:|---|---|---|---|---|
| tar | 20 | high 19, medium 1 | 7.5.19 | 8.0.0, 8.0.2, 7.5.24, 7.5.21 | pnpm-lock.yaml | transitive |
| minimatch | 4 | medium 4 | 3.1.5, 9.0.9, 10.2.5 | 11.0.8, 11.0.1 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| glob | 5 | medium 5 | 7.2.3, 13.0.6, 10.5.0 | 14.0.6, 13.0.7 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive |
| css-what | 3 | medium 3 | 6.2.2 | 8.1.0 | pnpm-lock.yaml | transitive |
| image-size | 2 | high 2 | 1.2.1 | 2.0.3 | pnpm-lock.yaml | transitive |
| zod | 2 | high 2 | 3.25.76, 4.6.7 | 4.6.6 | pnpm-lock.yaml; .migration-backup/package-lock.json | transitive; direct |

### Recommended upgrade paths

1. **tar — 20 alerts (19 high, 1 medium), transitive from Expo SDK 54 / @expo/cli 54.0.28.** Fixes span 7.5.21/7.5.24 and 8.0.0/8.0.2. To clear the full set, use a coordinated Expo/CLI/Metro update that supports tar 8.0.2 or later; do not force tar 8 into current parent ranges without native build checks.
2. **glob and minimatch — 9 alerts, transitive from Expo CLI, Metro, React Native and test tooling.** Current lock has glob 13.0.6/7.2.3 and minimatch 10.2.5. Patches vary by line (glob 13.0.7 or 14.0.6; minimatch 11.0.8/11.0.1). Update the parent Expo/React Native packages together instead of broad major overrides.
3. **css-what — 3 medium alerts, via css-select 5.2.2 from react-native-svg.** GitHub's patch is 8.1.0. Update the compatible selector stack and verify SVG rendering before taking the transitive major.
4. **zod — 2 high alerts (one direct in the migration snapshot), current workspace 3.25.76.** Patch is 4.6.6, a major change. Active app/generated schemas rely on Zod 3; plan and test a coordinated Zod 4 migration rather than forcing an override.
5. **image-size — 2 high alerts via Metro 0.83.3/0.83.7.** Patch is 2.0.3. Update Expo/Metro parents together and verify mobile bundling.

## Changes and alert-state permissions

- A previously prepared local dependency-fix change already contains broad version-bounded overrides and refreshes the tracked migration snapshot lockfile.
- This review updated orval from 8.9.1 to ^8.53.0 (same major, patched release) and esbuild from 0.27.3 to ^0.28.2. Orval config now targets TanStack Query v5 and Zod v3-compatible output; code generation and workspace typechecks pass.
- The GitHub inventory still has 437 open alerts. No Dependabot state was changed; local fixes have not reached the default branch.
- The connected GitHub integration has OAuth repo scope, which GitHub lists as accepted for the alert-update endpoint. A non-mutating PATCH with an empty body returned 422 because state was omitted; no valid state-changing request was sent.
- After merging fixes to the default branch, let GitHub rescan and auto-close fixed alerts. If an alert remains open, check **Security → Dependabot alerts**, confirm the changed manifest/version, and use **Close as fixed** only when the fix is on the default branch. Do not dismiss unfixed alerts.

Reference: https://docs.github.com/en/rest/dependabot/alerts?apiVersion=2026-03-10

## Audit method

- All 437 alerts came from five cursor pages. The connector rejects numeric page pagination.
- Local comparison matched package names and versions against each alert's vulnerable-version range. It is a conservative lockfile check; GitHub should verify fixed paths after merge.
