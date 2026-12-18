# SilverBullet — Fitness Tracker

A full-stack fitness tracking app for logging workouts, nutrition, body metrics, and training programs.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000 → $PORT)
- `pnpm --filter @workspace/fitness-tracker run dev` — run the frontend (port $PORT)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite (`artifacts/fitness-tracker`)
- API: Express 5 (`artifacts/api-server`)
- DB: PostgreSQL + Drizzle ORM (`lib/db`)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec at `lib/api-spec/openapi.yaml`)
- Build: esbuild (CJS bundle)
- Charts: Recharts

## Where things live

- `lib/api-spec/openapi.yaml` — source of truth for all API contracts
- `lib/db/src/schema/` — Drizzle DB schema (exercises, programs, routines, workouts, nutrition, body-metrics, profile)
- `artifacts/api-server/src/routes/` — all Express route handlers
- `artifacts/fitness-tracker/src/pages/` — all 8 frontend pages
- `lib/api-client-react/src/generated/` — generated React Query hooks (do not edit)
- `lib/api-zod/src/generated/` — generated Zod validation schemas (do not edit)

## Architecture decisions

- OpenAPI spec is the single source of truth; hooks + Zod schemas are auto-generated via Orval
- Profile and personal tracker records are scoped to the signed-in Clerk user ID; the first verified administrator claims legacy unowned records
- `workouts/stats/weekly` route registered BEFORE `workouts/:id` to avoid Express route collision
- Nutrition daily-summary accepts `date` as a plain string (YYYY-MM-DD); Zod query param validation bypassed for this endpoint because codegen produces `zod.date()` for date strings
- Body metrics and nutrition logs use float arithmetic from the DB — round on the frontend before display

## Product

- **Dashboard** — weekly volume chart, workout streak, calorie progress, recent activity feed
- **Workouts** — log sessions with sets/reps/weight/RPE, view history, delete entries
- **Nutrition** — daily food log by meal, macro breakdown with progress bars, food search
- **Programs** — create/manage training programs (e.g. PPL), mark active
- **Body Metrics** — weight trend chart, measurement history
- **Exercise Library** — browse exercises with muscle group / type filters, add custom exercises
- **Profile** — set calorie/macro goals, personal info

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

- Every account sees only its own tracker records. Administrators can add or revoke account access, but cannot view body progress photos or photo metadata.

## Gotchas

- Always run `pnpm --filter @workspace/api-spec run codegen` after changing `openapi.yaml`
- Always run `pnpm --filter @workspace/db run push` after changing DB schema files
- Nutrition date query param: bypass Zod validation, parse `req.query.date` directly as string
- React Query cache keys must match the exact URL path (e.g. `["/api/nutrition/daily-summary"]`)
- Expo SDK 54 expects React 19.1.0, while the installed Clerk SDK peer range starts at 19.1.4; keep Expo's compatible pin and re-check the peer ranges when upgrading either SDK.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
