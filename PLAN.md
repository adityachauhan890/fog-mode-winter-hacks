# Fog Mode — PLAN.md

## Context

Fog Mode is a Winter Hacks 2026 (Bharat Builds Tour) submission: a zero-login web app that models connection risk for Indian rail passengers transferring between trains during winter fog delays, and demonstrates a real (not mocked) serverless AWS pipeline — EventBridge-triggered risk evaluation, idempotent SNS email alerts, and a "Proof Inspector" that shows judges the actual backend state transitions. Deadline is Sun Dec 20, 2026 midnight IST. This plan is scoped to one vertical slice: one deterministic risk engine, one real AWS stack, one single-screen UI with a chaos simulator, built in 6 milestones with incremental commits.

## 1. Product Scope (Zero-Login, Judge-First Single Screen)

- `/web` is a single page. On mount it immediately renders a **hardcoded example** — New Delhi (`NDLS`) → Kanpur Central (`CNB`) → Lucknow (`LKO`) with a winter fog delay already applied — computed **client-side** via `@fogmode/engine` with no network round-trip, so a judge sees the full risk output in well under a second. In the background, the same payload is POSTed to the real API (upserted via a stable seed key) so the Proof Inspector has real backend history moments later.
- Identity model: no auth, no login screen, ever. The client generates a `journeyId` (ULID) and stores it in `localStorage`. Possession of the ID is the only access control. There is no list-all-journeys endpoint — the UI only ever queries IDs it already holds.
- Journey form: two legs (origin/junction/destination + scheduled times), `MobilityPreset` (`SOLO_LIGHT | HEAVY_LUGGAGE | ELDERLY_WHEELCHAIR`), `PlatformTransferScenario` (`SAME_PLATFORM | ADJACENT_PLATFORM | FOOT_OVER_BRIDGE | ELEVATOR_LIFT`), optional email for SNS alerts.
- `TelemetryProvider` interface lives in `@fogmode/engine` so the Lambda evaluator and the web instant-preview use the identical typed contract. Only `SimulatedTelemetryProvider` is implemented; a `LiveTelemetryProvider` contract is declared (stubbed, throws "not implemented") so it's visible but never wired in. The UI always shows an amber "SIMULATED TELEMETRY" badge next to live status, with a footnote describing the future live-adapter contract.

## 2. Core Risk Engine (`/packages/engine`, pure TS, zero AWS imports, no ambient `Date.now()`)

Every public function takes an explicit clock/`nowEpochMs` parameter — this is what makes the engine 100% unit-testable with zero AWS credentials, and reusable identically by the Lambda evaluator and the web's instant preview.

**2.1 Confidence decay → arrival uncertainty band**
```
HALF_LIFE_MIN = 20min, DECAY_K = ln(2)/HALF_LIFE_MIN, CONFIDENCE_FLOOR = 0.05
confidence(minutesSincePing) = max(FLOOR, exp(-DECAY_K * minutes))
earliestSpread  = 2 + (1-confidence) * 15   // early skew capped, trains rarely run early
worstCaseSpread = 2 + (1-confidence) * 60   // late skew wider, trains run late far more
expectedEta = scheduledArrival + reportedDelayMinutes
[earliestEta, expectedEta, worstCaseEta] = [expectedEta - earliestSpread, expectedEta, expectedEta + worstCaseSpread]
```
At 2m-old signal: confidence≈0.93, band ≈ `[-3,0,+6]` (tight). At 95m stale: confidence floors at 0.05, band ≈ `[-16,0,+59]` (wide) — clearly separates "confirmed on time" from "no signal."

**2.2 Platform-transfer buffer**
```
BASE_WALK_MIN = 5
PLATFORM_PENALTY = {SAME_PLATFORM:0, ADJACENT_PLATFORM:3, FOOT_OVER_BRIDGE:8, ELEVATOR_LIFT:6}
FOG_CROWD_MULTIPLIER = isFogActive ? 1.3 : 1.0
MOBILITY_BUFFER = {SOLO_LIGHT:0, HEAVY_LUGGAGE:5, ELDERLY_WHEELCHAIR:12}
requiredBufferMin = ceil((BASE_WALK_MIN + PLATFORM_PENALTY[scenario]) * FOG_CROWD_MULTIPLIER) + MOBILITY_BUFFER[preset]
```

**2.3 Hysteresis state machine + idempotency**
States `SAFE → WATCH → AT_RISK → MISSED` (MISSED terminal). Each tick recomputes target state fresh from current data (can jump multiple states in one tick, e.g. sudden +95m delay). Two margin metrics, asymmetric by design — upgrades use the pessimistic (stricter) one, downgrades require clearing the more lenient optimistic one, creating a hysteresis dead-zone that resists oscillation:
```
rawMargin = availableWindowMin - requiredBufferMin - reportedDelayMinutes
pessimisticEffectiveMargin = rawMargin - 0.3 * worstCaseSpread   // UNCERTAINTY_PENALTY=0.3: staleness alone only dampens, doesn't dominate
optimisticEffectiveMargin  = rawMargin + 0.5 * earliestSpread    // UNCERTAINTY_RELIEF=0.5: smaller bonus, downgrade harder than upgrade
```
| Transition | Metric | Threshold |
|---|---|---|
| SAFE→WATCH | pessimistic | `< 20` |
| WATCH→AT_RISK | pessimistic | `< 5` |
| AT_RISK→MISSED | pessimistic | `< -15` or `expectedEta > connectingDeparture` |
| AT_RISK→WATCH | optimistic | `> 15` |
| WATCH→SAFE | optimistic | `> 30` |

Cooldown + idempotency: `ALERT_COOLDOWN_MIN = 10`; `idempotencyKey = journeyId#targetState#floor(nowEpochMinutes/10)`. DynamoDB conditional `PutItem` (`attribute_not_exists(idempotencyKey)`) happens before any SNS publish — write success → publish + record `SENT`; `ConditionalCheckFailedException` → record `SUPPRESSED_DUPLICATE`, no publish. This guarantees exactly one email even if the custom-bus trigger and the 5-minute scheduled tick race on the same transition.

A ledger write (and therefore a possible email) is only attempted on a severity *upgrade that lands in `AT_RISK` or `MISSED`* — a `SAFE→WATCH` heads-up still updates the journey's state and shows up in the UI/Proof Inspector, but is deliberately not alert-worthy by itself. This is what keeps "Normal Winter Haze" and "GPS Blackout" (which only ever reach `WATCH`) silent while "Sudden Fog Cascade" still fires exactly once.

**2.4 Recovery ranking**
```
safeCutoff = expectedEta + requiredBufferMin
aggressiveCutoff = earliestEta + requiredBufferMin   // tighter alternate
confidenceTag = confidence>=0.7 ? HIGH : confidence>=0.4 ? MEDIUM : LOW
primary = candidates with departure >= safeCutoff, sorted asc, each {trainNumber, platform, marginMin, confidenceTag}
aggressiveAlternate = first candidate with departure in [aggressiveCutoff, safeCutoff), flagged isAggressiveAlternate
```

All of 2.1–2.4 are pure functions in `packages/engine/src/*.ts`, barrel-exported via `index.ts`. `package.json.main` points straight at `src/index.ts` — no compiled `dist/`, so esbuild bundles the TS directly (see §5).

## 3. AWS Architecture (`/infra/template.yaml`, `ap-south-1`)

**DynamoDB — 4 compact tables, `PAY_PER_REQUEST`** (chosen over single-table: simpler to reason about and debug live in front of judges, cost is irrelevant at this scale):
1. **JourneysTable** — PK `journeyId`. `legs`, `mobilityPreset`, `platformTransferScenario`, `subscriberEmail`, `subscriptionArn`, `currentState`, `lastEvaluatedAt`. The 5-min sweep does a bounded `Scan` (acceptable at hackathon scale; noted as the one spot a GSI could later optimize).
2. **TelemetrySnapshotsTable** — PK `journeyId`, SK `pingEpochMillis`. `legIndex`, `reportedDelayMinutes`, `minutesSinceLastPingAtCapture`, **TTL attr `ttl`** (now+24h). Latest ping = highest `ingestedAt` (write time) across the journey's rows, so a late-arriving stale ping still takes effect.
3. **AlertLedgerTable** — PK `idempotencyKey`. `journeyId`, `targetState`, `transitionEpochBucket`, `delayBucket` (debug-only, round(delay/5)*5, not part of the key), `snsMessageId`, `outcome` (`SENT`|`SUPPRESSED_DUPLICATE`). Conditional `PutItem` is the double-send guard.
4. **ExecutionTraceTable** — PK `journeyId`, SK `traceEpochMillis`. `triggerSource` (`SCHEDULED_TICK`|`TELEMETRY_EVENT`|`MANUAL_API`), `eventBridgeEventId`, `beforeState`/`afterState`, `riskMathBreakdown` (map), `ledgerOutcome`, `snsMessageId`, TTL 48h (demo-only). Feeds the Proof Inspector.

**ApiFunction routes (HTTP API v2):** `POST /journeys` (create) · `GET /journeys/{id}` · `POST /journeys/{id}/chaos` (body `{preset}`, writes synthetic telemetry + `events:PutEvents` on the custom bus so the demo doesn't wait on the 5-min schedule) · `POST /journeys/{id}/evaluate` (manual instant eval, calls the **same shared `evaluateJourney()`** as EvaluatorFunction — so ApiFunction needs the same DynamoDB+SNS permissions) · `POST /journeys/{id}/subscribe` (`sns:Subscribe`, Protocol `email`, `Attributes.FilterPolicy = {"journeyId":[id]}`) · `GET /journeys/{id}/subscription-status` (maps SNS's literal `"PendingConfirmation"` ARN string to `PENDING`/`CONFIRMED`) · `GET /journeys/{id}/traces` (Proof Inspector feed).

**EvaluatorFunction — dual EventBridge trigger, one idempotent flow:** (a) `Schedule: rate(5 minutes)` on the default bus with no detail → sweep all non-`MISSED` journeys; (b) a rule on a new `AWS::Events::EventBus FogModeBus` matching `source: fogmode.telemetry`, `detail-type: TelemetryUpdated` → fast-path single-journey eval. Both call `evaluateJourney(journeyId, clock)`: load journey + latest snapshot → run engine math → write trace → on severity upgrade, conditional ledger `PutItem` → publish-on-success only → update journey state.

**SNS:** one topic; `PublishCommand` always sets `MessageAttributes.journeyId`/`state` (`DataType: String`) and leaves `MessageStructure` unset (plain string, not `json`) — required for per-subscriber `FilterPolicy` on `MessageAttributes.journeyId` to work.

**IAM (least privilege):** ApiFunction — CRUD on JourneysTable/TelemetrySnapshotsTable, conditional `PutItem` + query on AlertLedgerTable/ExecutionTraceTable, `sns:Subscribe/SetSubscriptionAttributes/GetSubscriptionAttributes/Publish` scoped to the topic ARN, `events:PutEvents` scoped to `FogModeBus` ARN. EvaluatorFunction — same table access minus create, `sns:Publish` only (no Subscribe), no `events:PutEvents` (target-only). Use SAM's `DynamoDBCrudPolicy`/`SNSPublishMessagePolicy` where they fit; explicit inline `Policies:` for Subscribe/PutEvents since no managed template covers them.

**CORS:** `AllowOrigins: ['*']`, `AllowMethods: [GET,POST,OPTIONS]`, `AllowHeaders: [content-type]` — safe since zero-login means no credentialed requests.

**SNS pending-confirmation UX:** after `/subscribe`, UI shows "check your email to confirm" and polls `/subscription-status` every 5s for ~2 minutes, then falls back to a manual "I confirmed — refresh" button; flips to a green "alerts active" state on `CONFIRMED`.

Zero NAT/VPC/RDS/EC2 is automatic — neither Lambda declares a `VpcConfig`.

## 4. Fog Chaos Simulator & Live AWS Proof Inspector (`/web`)

Four one-click presets, each a deterministic fixture in the `/chaos` handler. Exact numeric fixtures are derived from the §2.3 thresholds but validated and tuned against unit tests in Milestone 2:
1. **Normal Winter Haze** — +15m delay, 2m-old signal → target: `SAFE`/`WATCH`, nowhere near alert thresholds.
2. **GPS Blackout** — 0m reported delay, 95m-stale signal → band widens a lot, but the 0.3× uncertainty-penalty weighting keeps it at `WATCH` at worst — proves staleness alone never false-triggers `AT_RISK`/`MISSED` or spams alerts.
3. **Sudden Fog Cascade** — +95m delay, fresh signal → jumps straight through to `AT_RISK`/`MISSED` in one tick, fires **exactly one** SNS email (ledger-proven), surfaces ranked next trains.
4. **Platform Swap + Oscillation Jitter** — `FOOT_OVER_BRIDGE` + `ELDERLY_WHEELCHAIR` (large buffer) with 3 pings ~90s apart hovering right around the `AT_RISK` boundary → proves hysteresis (no flicker back to `WATCH` between pings) and idempotency (same 10-min bucket → 1 `SENT`, rest `SUPPRESSED_DUPLICATE`).

**Live AWS Proof Inspector** — collapsible panel, single data source `GET /journeys/{id}/traces`: EventBridge event ID + timestamp, trigger source, before/after state, conditional-write outcome (`SENT`/`SUPPRESSED_DUPLICATE`), full risk-math breakdown, real `snsMessageId` when present, running suppressed-alert counter.

**TelemetryProvider placement:** interface + `SimulatedTelemetryProvider` in `packages/engine` (no AWS imports, reused by web's instant preview unchanged). The DynamoDB-backed adapter implementing the same interface for the real Lambda path lives in `infra/handlers/lib/` (it needs `@aws-sdk/*`, so it can't live in the AWS-import-free engine package). `LiveTelemetryProvider` stays a documented stub, never wired in.

## 5. Monorepo & esbuild Resolution

- Root `package.json`: `"workspaces": ["packages/*", "infra", "web"]`.
- `packages/engine/package.json`: `main`/`types` point directly at `src/index.ts` — **no build step**, so esbuild always bundles current source, never a stale `dist/`.
- `infra/package.json` and `web/package.json` depend on `"@fogmode/engine": "*"`; npm workspaces symlinks it into `node_modules`.
- Per-Lambda `Metadata` in `template.yaml`:
  ```yaml
  Metadata:
    BuildMethod: esbuild
    BuildProperties:
      Minify: true
      Target: "node24"
      Sourcemap: true
      EntryPoints: [index.ts]
      External: ["@aws-sdk/*"]
  ```
  `@fogmode/engine` is deliberately **not** in `External` (it's a local workspace package with no runtime presence outside the Lambda zip — must be inlined). `@aws-sdk/*` **is** externalized since the nodejs24.x runtime ships it natively.
- **Highest technical risk, validated first in Milestone 3:** confirm `sam build` resolves the `@fogmode/engine` workspace symlink through esbuild before writing any handler logic, so a monorepo tooling surprise doesn't stall the final afternoon.

## 6. Milestone Plan

| # | Milestone | Verify | Commit message |
|---|---|---|---|
| 1 | Monorepo scaffold: root `package.json` workspaces, base `tsconfig.json`, `.gitignore`, `AI_TOOLS.md` + `README.md` started, this `PLAN.md`, `packages/engine` skeleton + one passing test | `npm test --workspace=@fogmode/engine`, `npm run typecheck` | `scaffold monorepo workspaces + engine skeleton types` |
| 2 | Full engine logic (§2.1–2.4) + unit tests: decay at 2m/95m, buffer table × presets × scenarios, all 6 transitions incl. asymmetric thresholds, idempotency-key stability under jitter, recovery-ranking order/tags; exact §4 preset fixtures locked in against real test output | `npm test --workspace=@fogmode/engine`, `npm run typecheck` | `implement risk engine: confidence decay, transfer buffers, hysteresis state machine, recovery ranking` |
| 3 | SAM infra: 4 tables, custom bus, scheduled rule, SNS topic, both Lambdas with esbuild `Metadata`, IAM, HTTP API + CORS, Outputs; shared `evaluateJourney.ts`, 8 route handlers, SDK v3 wrapper libs. First action: smoke-test `sam build` resolves `@fogmode/engine` | `sam validate --template infra/template.yaml --lint`, `sam build --template infra/template.yaml`, `npm run typecheck` | `wire SAM infra: DynamoDB tables, EventBridge dual trigger, SNS topic, Lambdas with esbuild workspace resolution` |
| 4 | Web zero-login single screen: Vite+React+TS+Tailwind scaffold, hardcoded NDLS→CNB→LKO instant local preview, background hydrate via real API, journey form, subscribe UI w/ pending/confirmed polling, `TelemetryBadge` | `npm run build --workspace=@fogmode/web`, `npm run typecheck` | `web: zero-login single screen with preloaded NDLS-CNB-LKO example wired to live API` |
| 5 | Chaos simulator (4 presets) + Proof Inspector wired end-to-end against the **deployed** AWS stack; manual full run confirming exactly-one-send for presets 3 & 4 | `npm run build --workspace=@fogmode/web`, `npm run typecheck`; re-run `sam validate`/`sam build` if infra touched | `web: fog chaos simulator presets + Live AWS Proof Inspector wired to deployed stack` |
| 6 | Polish: README (architecture, setup/deploy, demo script), finalize `AI_TOOLS.md`, remove dead code, full clean re-run of all five verification commands, record demo with buffer before midnight | all five CLAUDE.md verification commands, run clean | `docs: README, AI_TOOLS.md disclosure, final polish for submission` |

Commits land incrementally as each milestone completes, real timestamps (Dec 19–20, 2026).

### Critical files
- `packages/engine/src/index.ts` — confidence decay, buffer table, hysteresis state machine, idempotency key, recovery ranking
- `infra/template.yaml` — DynamoDB tables, dual EventBridge triggers, SNS topic, IAM, esbuild `Metadata`, CORS
- `infra/handlers/lib/evaluateJourney.ts` — shared idempotent evaluation flow
- `web/src/App.tsx` — zero-login single screen, preloaded example, chaos simulator, Proof Inspector
- `package.json` (root) — npm workspaces wiring

### Verification (end-to-end)
1. `npm test --workspace=@fogmode/engine` — engine math correctness.
2. `npm run typecheck` — whole monorepo.
3. `sam validate --template infra/template.yaml --lint` and `sam build --template infra/template.yaml` — infra correctness incl. esbuild workspace resolution.
4. `npm run build --workspace=@fogmode/web` — web build.
5. Manual: `sam deploy` to a real `ap-south-1` stack, run all 4 chaos presets against it, confirm presets 3 & 4 each produce exactly one SNS email and the Proof Inspector shows real EventBridge event IDs + SNS MessageIds.
