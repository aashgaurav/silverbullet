# SilverBullet contributor release workflow

This guide describes how a task moves from sprint selection to a verified code
release. It is a practical overview, not a replacement for the detailed
release-manager and documentation-manager operating instructions.

## 1. Select and start a sprint

1. Review the open Replit project tasks and agree with the user which tasks
   belong in the sprint. Every piece of work must belong to an agreed task;
   do not add or change tasks yourself.
2. Check the app repository state and identify any unreleased work already on
   `CERT`. Resolve whether that work carries forward or joins the sprint before
   starting new work.
3. Start from the current `CERT` branch, keeping it synchronized with `main`.
   If `CERT` does not exist, create it from the current `main`.
4. Add the sprint to [`SPRINTS.md`](../SPRINTS.md), using an ID such as
   `S-YYYYMMDD` (append `-2`, `-3`, and so on for additional sprints on the
   same day). Record its tasks, start date, status, and relevant notes.

All task implementation and documentation changes go to `CERT` first. Do not
commit or push sprint work directly to `main`. Keep commits focused on one
task, include its `[T<number>]` in the commit subject, and include a `Why:`
line when the task description provides a reason. Push completed work and
substantial progress to `CERT` regularly.

## 2. Implement and check the affected areas

Choose checks based on what changed; no single focused test command covers
every web, mobile, API, and shared-library behavior.

| Change area | Available checks and validation |
| --- | --- |
| Shared libraries and workspace packages | `pnpm run typecheck` runs the library build checks and package typechecks. The root `pnpm run build` runs typecheck and recursive package builds when the artifact build environment is configured. |
| Web app | `pnpm --filter @workspace/fitness-tracker run typecheck`; available focused tests include `test:profile-password` and `test:body-history`. Build with `pnpm --filter @workspace/fitness-tracker run build` when the web artifact's `PORT` and `BASE_PATH` are configured. |
| Mobile app | `pnpm --filter @workspace/fitness-tracker-mobile run typecheck`; its package also provides `build`. Validate changed mobile flows on the relevant preview or installed build. The package currently has no general `test` script. |
| API server | `pnpm --filter @workspace/api-server run typecheck` and `pnpm --filter @workspace/api-server run build`. Run focused tests where the changed behavior has them; this package currently has no general `test` script. |
| API contract and generated clients | After changing `lib/api-spec/openapi.yaml`, run `pnpm --filter @workspace/api-spec run codegen`, then run the relevant typechecks and tests. Do not hand-edit generated client or schema output. |
| Body-composition library | `pnpm --filter @workspace/body-composition test`. |
| Scripts and cross-package checks | Use the relevant `@workspace/scripts` test script when it covers the change, such as `test:profile-age` or `test:profile-unit-preferences`. |

These are examples of scripts that exist in the current workspace, not a
requirement to run unrelated tests for every task. Check the relevant
`package.json` before choosing a focused command. Run available automated checks
for affected code, and add focused checks only when they are part of the task
scope. A green typecheck does not replace behavior testing.

For shell builds of web or mobile artifacts, use the matching `PORT` and
`BASE_PATH` values from that artifact's `.replit-artifact/artifact.toml`.
Managed workflows supply their configured service environment. The root build
does not automatically supply each artifact's service-specific values to a
shell command.

## 3. Hand off for testing and record results

When the sprint work is ready:

1. Confirm the `CERT` work is pushed and the working tree is clean.
2. Give the user a test sheet with two to five concrete steps and expected
   results for each task, plus a short regression checklist for shared flows
   that changed. Include the relevant web, mobile, or API path; do not claim
   signed-in screens were verified if they were not.
3. Draft the sprint changelog, decision records, and any Wiki updates while the
   user tests. Keep Wiki changes local and unpublished.
4. Record each automated command and outcome, focused/manual validation, test
   handoff, defects and retests, and the user's task-level results in the
   sprint documentation. If a check was not run, do not report it as passed.

If testing finds a defect, fix it on `CERT` under the same task and hand off
only the affected retest steps. If the user accepts only part of a sprint,
identify accepted and rejected tasks separately. Get the user's approval
before reverting rejected code; after an approved rollback, align the Replit
workspace and task status through the agreed rollback or defect-fix route.
Update the documentation to match the final tested and accepted scope.

## 4. Finalize documentation and obtain release authorization

Maintain the three documentation records for their separate purposes:

- [`docs/CHANGELOG.md`](CHANGELOG.md) records what each sprint changed,
  including testing and sign-off.
- [`docs/DECISIONS.md`](DECISIONS.md) records choices with meaningful
  alternatives and trade-offs. Do not create a decision entry for routine
  implementation details.
- The GitHub Wiki is the living guide to current functionality. Update pages
  affected by signed-off changes and link them to the relevant changelog
  entry. [`docs/wiki/`](wiki/) contains version-controlled Wiki copies and is
  a fallback when the separate Wiki is disabled or unavailable.

Before release, finalize the changelog and decision records on `CERT`; do not
document rejected or rolled-back work as a current feature. Recheck the Wiki's
configured remote and tracking branch, working tree, and commits on both sides.
Also fetch the app repository and confirm `main` and `CERT` are clean and have
not moved unexpectedly. Reconcile remote changes without discarding either
side; do not use `reset --hard` or force-push. Stop and ask the user if either
repository cannot be reconciled safely. If reconciliation changes Wiki
wording, show the changed wording and get approval.

Testing approval and documentation approval are not permission to release.
Present the final documentation and obtain the user's explicit choice to
approve it **and authorize release to `main`**. If the user defers release,
keep the work on `CERT`.

## 5. Release code and Wiki, then close the sprint

After explicit authorization:

1. Fetch and fast-forward local `main`. If it advanced beyond the preflighted
   commit, synchronize `main` into `CERT`, rerun affected checks and
   documentation review, and get approval again if the release contents
   changed.
2. Merge `CERT` into `main` with a no-fast-forward merge, push `main`, then
   create and push the sprint's annotated tag (for example, `S-YYYYMMDD`).
3. Only after the app branch and tag pushes succeed, push the preflighted Wiki
   changes with a normal fast-forward push. Verify both repositories. These
   are separate repositories, so the two pushes cannot be atomic.
4. If `main` or the tag succeeds but the Wiki push fails, do not automatically
   revert `main`. Report what succeeded, keep the Wiki pending, fetch and
   reconcile both sides without force-pushing, then retry. Stop and ask the
   user if safe reconciliation is not possible; do not call the release fully
   complete until both repositories are verified.
5. Merge the released `main` back into `CERT`. Record the sprint as `Released`
   with its tag in `SPRINTS.md` on `CERT`, so that status travels with the next
   release rather than being committed directly to `main`. Report released
   task numbers so the Replit task list can be updated by its owner.

In this process, releasing means merging and pushing code to the repository's
`main` branch and publishing the associated documentation. It does **not**
publish or redeploy the app through Replit Deployments. App publication and
deployment settings remain under the user's control.

## Project references

- [Sprint records](../SPRINTS.md)
- [Changelog](CHANGELOG.md)
- [Decision records](DECISIONS.md)
- [Version-controlled Wiki pages](wiki/)
- [Project run and workspace notes](../replit.md)
