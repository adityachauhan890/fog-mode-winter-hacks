# AI Tool Usage Disclosure

Fog Mode was built for Winter Hacks 2026 (Bharat Builds Tour) using Claude Code (Anthropic) as a pair-programming and architecture tool. This log is updated per milestone per the project's Honesty & AI Disclosure rule in `CLAUDE.md`.

## Milestone 1 — Monorepo scaffold + engine skeleton (2026-12-19)

- Used Claude Code (plan mode) to design the full architecture: risk-engine math (confidence decay, transfer buffers, hysteresis state machine, idempotency), DynamoDB schema, SAM/Lambda/EventBridge/SNS wiring, esbuild monorepo resolution, and the 6-milestone plan — written to `PLAN.md` and approved before any code was written.
- Used Claude Code to scaffold the npm workspaces monorepo (`package.json`, `tsconfig.base.json`, `.gitignore`), and to implement the first engine module (`confidence.ts`, §2.1 of `PLAN.md`) with its unit tests.
- All architectural decisions and numeric constants were reviewed and approved by the author before being committed.

## Milestone 2 — Full risk engine + unit tests (2026-12-19)

- Used Claude Code to implement the remaining engine modules: platform-transfer buffer (`buffer.ts`), the hysteresis + idempotency state machine (`stateMachine.ts`), recovery ranking (`recovery.ts`), the four Fog Chaos Simulator preset fixtures (`presets.ts`), and the pure `evaluateTick` composition function that threads them together.
- Used Claude Code to write and run the unit/integration test suite (32 tests) that locks in the exact numeric behavior of all four chaos presets — including proving "Sudden Fog Cascade" and "Platform Swap + Oscillation Jitter" each produce exactly one ledger `SENT` outcome.
- During implementation, refined `shouldAttemptAlert` so only transitions into `AT_RISK`/`MISSED` are alert-worthy (a `SAFE→WATCH` heads-up never emails) — a correction caught and fixed before committing, documented in `PLAN.md` §2.3.

## Milestone 3 — SAM infra (2026-12-19)

- Used Claude Code to author `infra/template.yaml` (4 DynamoDB tables, custom EventBridge bus + 5-minute schedule, SNS topic, HTTP API with CORS, IAM least-privilege policies, per-Lambda esbuild `Metadata`) and the Lambda handlers/libraries (`handlers/api`, `handlers/evaluator`, `handlers/lib/*`) implementing the routes and the shared `evaluateJourney()` flow described in `PLAN.md` §3.
- Claude Code installed tooling missing from this machine (AWS SAM CLI via pip, esbuild globally) after flagging the gap and getting explicit confirmation to proceed, then ran `sam validate --lint` and `sam build` to verify the template and confirm `@fogmode/engine` is correctly inlined into both Lambda bundles by esbuild while `@aws-sdk/*` stays external — the single highest-risk item called out in the plan.

## Milestone 4 — Zero-login web single screen (2026-12-19)

- Used Claude Code to scaffold `/web` (Vite + React 19 + TypeScript + Tailwind v4) and build the single-screen UI: the hardcoded NDLS→CNB→LKO example computed instantly client-side via `@fogmode/engine`'s `evaluateTick`/`rankConnectingTrains` with no network round-trip, a background hydration pass against the real HTTP API (upserting the demo journey, seeding it with the matching `NORMAL_WINTER_HAZE` chaos fixture, and running a manual evaluation), a custom-journey form, the always-visible "SIMULATED TELEMETRY" badge, and an SNS email-subscription flow with pending/confirmed polling.
- Verified `npm run typecheck` and `npm run build --workspace=@fogmode/web` both pass, and confirmed via `curl` that the Vite dev server serves the app and transforms `App.tsx` without errors. The Chrome extension used for visual browser testing was not connected in this session, so the rendered UI was not visually screenshotted — this is noted as an open item for the author to confirm visually before the demo.

## Milestone 5 — Chaos simulator, Proof Inspector, real AWS deploy (2026-12-20)

- The author set up an IAM user's AWS credentials locally (after Claude Code flagged that root account keys had briefly been pasted into chat and should never be used — the author rotated/deleted that root key). Claude Code verified the new credentials resolved to an IAM user, not root, before running `sam deploy` to a real `ap-south-1` stack (`fog-mode-dev`).
- Used Claude Code to build the `ChaosSimulator` and `ProofInspector` web components and wire them to the live API.
- Smoke-testing the deployed stack surfaced a real design gap: `evaluateJourney` only reads the *latest* telemetry snapshot, so the original `/chaos` handler (which wrote all of a preset's pings up front and fired one EventBridge event) would skip straight to the last ping's state instead of replaying the hysteresis/idempotency sequence for multi-ping presets. Claude Code fixed this by evaluating immediately after each ping write, and re-verified by re-deploying and re-running all four chaos presets directly against the live stack via real HTTP calls — including the oscillation-jitter preset, which now shows exactly one real SNS `SENT` and the rest `SUPPRESSED_DUPLICATE`, with the async EventBridge-triggered evaluation landing as a bonus suppressed entry.
- Claude Code deleted the smoke-test journeys it created during this verification from the live `JourneysTable` so they don't clutter the real demo data or get swept indefinitely by the 5-minute schedule.

## Milestone 6 — Polish and final verification (2026-12-20)

- Used Claude Code to write the full `README.md` (architecture summary, setup/deploy instructions, a step-by-step demo script, and a "known simplifications" section) and finalize this disclosure log.
- Used Claude Code to enable `noUnusedLocals`/`noUnusedParameters` across the whole monorepo (previously only `web` had it, from the Vite scaffold default) as a dead-code check; it found nothing to remove, so the setting was kept as a permanent stricter baseline rather than reverted.
- Ran all five `CLAUDE.md` verification commands clean in one pass immediately before this commit: engine tests (32/32), monorepo typecheck, web build, `sam validate --lint`, and `sam build`.

## UI/UX polish pass — "Foggy Winter Night" theme (2026-12-20)

- Used Claude Code to restyle `/web` only (no infra/engine/API changes) for the demo recording: a dark winter-slate theme with Plus Jakarta Sans + JetBrains Mono, a redesigned hero risk card (confidence gauge, animated uncertainty timeline with a real buffer breakdown, state-change pulse), a visual corridor route strip, a numbered Fog Chaos Simulator deck, boarding-pass-style recovery rows, and a slide-over Live AWS Proof Inspector with a pipeline flow strip and copy-to-clipboard IDs. Added the SMS-preview toggle `/web` was missing (required by `CLAUDE.md`'s NotificationAdapter/India-SNS rule) with the simulated/DLT-inactive disclaimer intact. `prefers-reduced-motion` disables all animation; `idempotencyKey` was deliberately left out of the Proof Inspector since the current trace API doesn't expose it and adding it would require touching `/infra`, which was out of scope — flagged to the author rather than fabricated.


## Demo video and telemetry-ordering fix (2026-12-20)

- Used Claude Code to write the `demo/` scripts (Playwright capture of the live site, FFmpeg captions) that generate the demo video. The UI is not mocked; the recorder aborts if live backend outcomes don't match the captions.
- Recording exposed a bug: the backend chose the latest telemetry ping by event time, so the GPS Blackout and Fog Cascade presets lost to the demo trip's freshly seeded ping. Claude Code changed `getLatestTelemetrySnapshot` to select by a new `ingestedAt` write time, and checked it by running the API handler against in-memory AWS stubs.
