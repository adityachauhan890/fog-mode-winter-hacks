\# Fog Mode — Winter Hacks 2026 (Bharat Builds Tour)



\## Non-Negotiable Constraints

\- Deadline: Sunday, Dec 20, 2026, midnight IST. One rock-solid vertical slice beats five half-built features. No auth/login screens.

\- AWS Stack (`ap-south-1`, Mumbai): AWS SAM with EventBridge (scheduled rule + custom bus), Lambda (`nodejs24.x`, esbuild), DynamoDB (`PAY\_PER\_REQUEST`), SNS (Email subscriptions + per-journey FilterPolicy), API Gateway (HTTP API v2), and AWS Amplify Hosting for `/web`.

\- Node.js 24 Rule: Strictly `async/await` Lambda handlers (NO callback parameter) and AWS SDK v3 (`@aws-sdk/\*`).

\- India SNS Rule: Do NOT rely on India SMS (blocked by SMS sandbox + DLT registration). Use \*\*SNS Email subscriptions\*\* with `MessageAttributes` FilterPolicy so each user only receives their own journey's alerts. Keep `NotificationAdapter` cleanly typed so SMS is shown strictly as a clearly labeled simulated preview.

\- Cost Guardrail: Zero NAT Gateways, no VPC-attached Lambdas, no RDS, no EC2, TTL enabled on telemetry snapshots.

\- Repo History Rule: Incremental commits per milestone matching Dec 18–20. Never squash or force-push. Never commit `.env`, AWS keys, or `samconfig.toml` secrets.

\- Honesty \& AI Disclosure: Maintain `AI\_TOOLS.md` logging Claude Code usage for the submission write-up. Clearly label simulated rail telemetry vs. future live feed adapters in UI and README.



\## Workspace Layout \& Verification Commands

\- `/packages/engine` — pure TypeScript risk engine \& tests (`@fogmode/engine`)

\- `/infra` — AWS SAM template (`template.yaml`) + Lambda handlers

\- `/web` — React + Vite + TypeScript + Tailwind SPA

\- Test engine: `npm test --workspace=@fogmode/engine`

\- Typecheck all: `npm run typecheck`

\- Build web: `npm run build --workspace=@fogmode/web`

\- Validate SAM: `sam validate --template infra/template.yaml --lint`

\- Build SAM: `sam build --template infra/template.yaml`

