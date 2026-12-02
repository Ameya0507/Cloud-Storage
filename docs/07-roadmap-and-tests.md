# 07 — Implementation roadmap and validation

## Milestones (illustrative 6–8 weeks part-time)

Time is an estimate for your own development, not a promise of completion. Build one vertical slice at a time. Use Git branches/PRs even if solo; every task gets acceptance criteria and tests. Never let an AI coding agent rewrite the project wholesale. Give it one milestone, relevant documents, and explicit constraints.

| Milestone | Tasks in implementation order | Exit gate |
|---|---|---|
| M0: Feasibility (1–2 sessions) | Verify actual Azure meter, region and credit; run minimal Go storage auth spike for chosen provider; confirm Caddy TLS hostname path; record ADRs and cost approval | Known eligible infrastructure, local dev works; no unexplained resources |
| M1: Foundation (week 1) | Initialize repo/CI; scaffold SPA, Go app, migrations, config and local storage adapter; owner CLI, sessions, CSRF, auth screens; health checks | Login/logout and unauthorized access tests pass |
| M2: Core drive (week 2) | Metadata schema; folder tree, CRUD, revision checks; list API and desktop/mobile shell; upload reservation and chunk state; streaming local backend | Upload/download exact bytes, folder navigation, repeat/retry and quota tests |
| M3: Recovery and cloud (week 3) | Trash/restore/purge, reconciler, backup/export/restore; selected Azure adapter + contract tests; controlled real-cloud integration | Crash recovery, quota consistency, restore from fresh DB/objects |
| M4: MVP deploy (week 4) | Bicep baseline, systemd/Caddy, TLS, SSH hardening, managed identity, low-cost release; mobile and accessibility tests; measure memory/CPU/transfer; cost check | P0 release gate, backup verified, no anonymous content |
| M5: Polish (week 5) | Preview, search refinement, favorites, recents, details, themes, responsive layouts, keyboard shortcuts, PWA install | Complete core journeys on desktop and phone; visual and a11y checks |
| M6: Sharing (week 6) | Expiring pinned-version shares, password grant, revoke, egress/rate cap, redacted logs; public UI | Adversarial link tests, cost and abuse review, explicit enable toggle |
| M7: Stretch (weeks 7–8+) | Choose one: version history, study library or storage migration. Do not start sync/encrypted vault simultaneously | Feature-specific ADR, tests, quota policy and docs |

## Task cards for the first vertical slice

- DEV-01: Configure Go and frontend tooling, lint/test scripts, lockfiles, local start docs, example env. Exit: clean clone runs without cloud credentials.
- DEV-02: SQLite migration + repository tests; root node seeded through admin CLI; test uniqueness and rollback.
- AUTH-01: create account CLI + Argon2id benchmark; login/session/logout, middleware and Origin/CSRF. Exit: no auth bypass.
- UI-01: AppShell, accessible login, file table, mobile nav and loading/empty/error variants; mocked API first.
- DRIVE-01: folder list/create/rename/move, cursor pagination, cycle and collision protection; all ownership checks.
- STORE-01: adapter interface + local implementation; fault injection tests and immutable object keys.
- UP-01: upload session quota reserve, bounded chunks, digest checks, idempotency, cancel/cleanup; test concurrent quota.
- UP-02: transfer queue, progress and retries; verify 100 MB file download SHA-256 equals original.
- REC-01: trash/recover, purge job, orphan reconciliation; restore missing-parent case.
- OPS-01: export manifest and test restore to new state; release only after failure simulation.

## Test matrix

| Area | Cases (minimum) | Level |
|---|---|---|
| Auth | invalid login, lockout limits, CSRF, expired/revoked cookie, logout, unauthorized access | unit + HTTP |
| Files | empty folder, Unicode, invalid names, collision/casefold, depth, cycles, simultaneous rename/move | integration |
| Upload | zero bytes, 4 MiB boundary, 100 MB, oversize, partial request, wrong digest, duplicate chunk, wrong offset, expired upload | integration + E2E |
| Concurrency | simultaneous reservation exceeds quota, crash between cloud write and DB update, concurrent completion, stale revision | race + fault injection |
| Cloud adapters | retries/timeouts, range reads, missing object delete, idempotent chunk retry, finalize incomplete upload, permission failures | contract + real Azure gated |
| Download | SHA-256 match, HEAD, valid/invalid Range, Unicode filename, aborted client, no anonymous access | integration |
| Recovery | subtree trash, restore collision/missing parent, quota retained, failed purge, job retry, orphan cleanup | integration |
| Sharing | wrong password, revoked/expired link, wrong file ID, trash invalidates, token absent from logs, throttling | integration + E2E |
| Preview | PDF range loading, malformed PDF, SVG/HTML disguised extension, large text, unsupported format | browser + security |
| UI | 360/390/768/1440 px, light/dark, keyboard selection, modal focus, offline/retry, screen reader smoke | Playwright + manual |
| Backup | consistent export, checksum mismatch rejection, fresh restore, missing object, account-independent export | recovery drill |
| Performance | 10k nodes, two parallel 100 MB transfers, p95 list latency, peak RSS, CPU credits, timeout and connection limits | benchmark on candidate VM |
| Deployment | reboot/mount check, TLS renewal path, rollback, managed identity failure, logs and budget review | staging smoke |

Use temporary per-test storage/DB; no real secrets in CI. Real Azure test creates minimal data, verifies operations, cleans up and has manual authorization. Include negative tests for each mutation. Use fuzz tests for filename/range parsing and quota edge cases. For failure injection, mock provider timeouts and process restarts; verify DB and byte counts converge. Avoid relying only on test coverage percentage.

## Release gates

P0 complete, CI green, no unresolved high-severity known vulnerabilities, no public container/share, HTTPS confirmed, credentials outside repo, all P0 permission tests green, backup restore demonstrated, VM reboot verified, cost reviewed, performance limits measured and documented, accessibility blockers addressed, known limitations explicit. If a test fails, defer feature, reduce limits, or fix rather than mark passed. Release candidate includes migration plan and rollback instructions. Public sharing remains off until M6. No sensitive real files during initial testing.

## Portfolio deliverables

README with architecture diagram, scope, screenshots at desktop/mobile and light/dark, demo GIF with synthetic data, setup and local dev guide, threat model, cost breakdown with verified actual meters (redact account), API spec, CI badge, benchmark measurements, ADRs, backup/restore walkthrough and limitations. Record a short demo: login, upload, search, preview, trash/restore, share/revoke, quota. Explain why a modular monolith, immutable objects, SQLite and managed identity are intentional design decisions. Publish code without personal files, .env, cloud IDs, secrets or live public links.

## AI-assisted implementation handoff prompt

"Read README and planning documents 01–09. Implement only milestone M1 (or the next explicitly selected milestone). First inspect repo and list assumptions, then propose small commits. Respect storage adapter boundary, quota and threat model; do not provision Azure or add paid services; do not alter stack or schema silently. Add tests for happy paths and negative cases, run relevant checks, summarize changes and unresolved issues. Do not claim tests pass if not executed. Update ADRs only for approved changes."

Maintain a `STATUS.md` in the future repository: milestone, completed tasks, decisions, tests run, blockers and next task. Keep plans as living engineering documents, not a mandate to implement speculative features.
