# Backend review hardening delivery

Branch: `eqzhou/fix-auth-backend` (worker branch based on the assigned integration work).

## Fixes

- P1-1: Release readiness now requires authenticated gating plus existing users or an invite.
  Deployment validates both existing and newly installed remote configuration, blocking
  blank bootstrap secrets without printing values or changing existing configuration.
  First-admin registration checks direct loopback client, allowed local Host, and absence
  of forwarding headers; the repository enforces the decision inside its registration
  transaction. Status reports invite requirements for the requesting origin.
  Integration tests reconstruct legacy business tables, reject remote first registrations,
  verify unclaimed legacy ownership, and allow local initialization.
- P1-2: Added ContextVar invocation receipts populated by production OpenAIAdapter billing.
  No shared cumulative-cost subtraction is used. SQLite BEGIN IMMEDIATE reserves money
  and calls atomically; settlement applies the invocation cost difference and refunds
  unbilled production calls. Structured SDK fallback charges, unsuccessful local JSON
  parsing, and audio read failures retain provider charges. Images reconcile their
  reservation with the gateway estimate. Offline/test gateways retain historical counts.
  Tests exercise production SDK paths with local provider fakes, simultaneous tenants,
  atomic reservations, prebilling failures, image settlement, and speech cache hits.
  USER_DAILY_BUDGET_USD=0.0001 and unlimited call count are covered for text and voice;
  voice estimates exceed this tiny budget and therefore return 429 before external billing.
  Costs use the adapter's existing token and media estimates, not provider invoice data.
- P1-3: Drawing downloads return private, no-store and Vary: Cookie, Origin.
  Regression checks explicitly reject immutable/max-age and verify 401 after logout.
- P2-3: Non-admin over_budget depends solely on personal quota; ai_live reflects configured
  service availability. Changing global budget exhaustion cannot alter member responses.
- P2-4: Startup reuses dist only with index.html, matching HEAD marker, and clean web source;
  otherwise pnpm install --frozen-lockfile and pnpm build run. SKIP_WEB_BUILD=1 is available.
- P2-2/P2-5: Both cleanup races observe actual successful writes inside the tenant directory
  before checking recursive cleanup. Session grading moved to step_grading.py.
  Authentication tests were split by domain/transport/isolation/quota responsibility;
  all 9 original core and 10 original API test functions were retained.

## Validation

- `uv run ruff check .`: `All checks passed!`
- `bash -n scripts/activate_family_release.sh && bash -n scripts/deploy_caddy.sh && bash -n scripts/start_learning_hub.sh`: exit 0.
- `uv run pytest -v`: `1 failed, 120 passed in 5.47s`.
- Sole failure: test_orchestrator_api.py::test_full_sister_explorer_and_brother_director_api_flows,
  line 149, SPA root returns 404 because this worker checkout has no web/dist/index.html.
  All preceding backend assertions in that test pass; web was outside worker ownership.
- `uv run pytest -v -k 'not test_full_sister_explorer_and_brother_director_api_flows'`:
  `120 passed, 1 deselected in 5.31s`.
- `git diff --check`: clean.
- All changed source, test, script and report files are <=350 lines.
- No files under play-together-early-learning/web were changed; no push or PR performed.

Remaining integration action: build the frontend in its owning workspace and rerun the SPA
HTML case. Existing public installations with blank bootstrap secrets now intentionally
require an operator to configure REGISTRATION_INVITE_CODE before deployment can activate.
