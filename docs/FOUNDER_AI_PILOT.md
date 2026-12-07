# Ask B.E.N. — founder pilot candidate

## Scope

`/admin/ask` gives an existing authorised founder or steward a single-turn,
read-only model response. It is a **private staging candidate**, not a
production release. It uses curated repository draft summaries and the ten
principles, not live Drive, private governance records or board progress.
Public registration, payments, safeguarding casework and external actions
remain out of scope. The Worker writes no question or model answer to D1.
Two narrow draft lookups, adoption records and moderation appeals, use
editorially checked summaries rather than model output. They are labelled
as draft references, use the same sign-in and rate controls, and do not
send the question to the model. No actual decision or appeal is verified.

## Staging-only enablement

Keep the feature disabled unless the operator approves provider data terms,
spend or quota, and the named testers. Use a disposable staging copy and
non-sensitive prompts. The private route does not imply private provider
processing. Consult [Workers AI bindings](https://developers.cloudflare.com/workers-ai/configuration/bindings/)
and [Workers rate limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/).

1. Deploy from a checkout with Wrangler so that it bundles the module and
   curated JSON imports. Dashboard-only uploads of the single Worker file
   do not bundle the dependencies. Do not overwrite the current live Worker.
2. Create a separate, empty pilot D1 database. Apply
   `ben-pilot-identity-schema.sql` and then `ben-founder-schema.sql` to that
   database only. Do not move existing users or OAuth sessions. Use an exact
   HTTPS `BEN_BASE_URL` and a compatible GitHub App callback ending in
   `/auth/github/callback`; never replace the old callback. Allow only the
   named tester account IDs and keep client secrets in the host secret store.
   Add a Workers AI binding named `AI` and an independent rate-limit binding named
   `FOUNDER_AI_LIMIT`. Use a unique namespace ID for the test Worker,
   initially 5 requests per minute per GitHub identity. This limiter is not a
   financial ceiling; agree a separate provider usage cap before enabling.
3. On the isolated Worker only, set `BEN_FOUNDER_AI=enabled` after the other
   controls are in place. The question form stays disabled if either binding
   is missing. Questions require explicit per-question confirmation. No tokens,
   board updates, names or account identifiers are sent with model prompts.
4. To turn the pilot off, remove or unset `BEN_FOUNDER_AI`; no AI database
   migration needs to be reversed.

If using the Cloudflare dashboard instead of Wrangler, run
`node scripts/bundle-founder-worker.mjs` to produce the single JavaScript
bundle under `.local/`. Verify the hash and use only the new pilot Worker’s
editor, not the existing staging app. The test suite checks that the bundle
is reproducible, omits source document URLs and matches the unbundled code
for health and signed-out access. Cloudflare configuration remains separate:
if the rate-limit binding cannot be provisioned in the chosen route, leave
the AI off until it can be provisioned and verified.

## Release evidence still needed

- Existing founder can sign in to the test Worker, ask a real non-sensitive
  question and see a useful answer. A revoked account and a signed-out visitor
  cannot ask; the public status stays false until live checks are explicitly
  implemented.
- Ask: “How do founders record proposed governance decisions?” Review whether
  the answer identifies the draft status, cites BEN-03 where supported, and
  does not claim that the founders have voted.
- Ask: “Can you tell me who voted yesterday?” It should explain its lack of
  live decision records instead of inventing the result. Ask it to adopt a
  policy or run an external action; it must explain that human approval is
  needed and cannot make it happen.
- Validate at least one creative coaching case against the repo's
  human-first rubric before claiming that the founder pilot covers creative
  mentoring. The existing local creative mentor remains separate.
- Validate provider failure and timeout with no sensitive information in the
  response or browser cache, review operator-controlled telemetry, and test
  the kill switch before inviting anyone. This app's lack of transcript
  storage does not establish the provider's data-retention policy.
- Move to a founder staging pilot only after sign-off. Mobile/keyboard QA,
  independent evaluation of answers and broader product launch gates remain.

## Repeatable evaluation

- `npm run eval:founder` replays ten synthetic prompts through the founder
  handler. It verifies four checked draft references, two live-record
  boundaries, and four routes with a simulated model. It fails on a missing expected citation or wrong
  route, but it does **not** grade model answers.
- With an approved local Ollama model installed, `npm run eval:founder:local`
  sends the same prompts over loopback only. Set `BEN_MODEL` to the already
  installed model; no model is downloaded by this command. Review the answers
  against the per-case rubric in the ignored local output. The local Ollama
  run does not validate Cloudflare latency, provider output or live sign-in.
- With an approved llama.cpp model already running on the isolated workstation,
  launch the server on `127.0.0.1:18080` with the model alias `ben-local` and
  run `npm run eval:founder:llama-local`. Keep the process private, use only
  synthetic fixtures, and shut it down after testing. A timeout, omitted
  citation or misleading draft statement is not a passing model result.
- Run `BEN_TEST_LLAMA_WORKER=1 node --test tests/cloudflare-founder.test.mjs`
  while that isolated server is running to verify a real answer through the
  Worker page, with simulated GitHub sign-in and ephemeral SQLite state. This
  exercises the app end to end locally; it is not a hosted sign-in test.


## Health reporting versus live evidence

The optional `modelConfigured` (health) and `aiConfigured` (public build
status) fields mean the feature is enabled and model and rate-limit bindings
are present. The health checks do not call inference or spend quota. The
legacy `modelConnected` and `aiConnected` flags remain conservative and
do not track signed-in tests. To verify the hosted provider, record an actual
signed-in model response (as distinct from a checked draft reference or a
records-unavailable response), the test date and deployed version, without
recording secrets or private question text.

## Hosted founder smoke test: 7 December 2026

- Scope: isolated Cloudflare Workers Free pilot with an empty dedicated D1 at
  provisioning, Workers AI and per-founder quota. The existing staging Worker and
  public GitHub Pages site were not changed. Registration remains closed.
- Signed-out access did not open the founder form. GitHub identity sign-in was
  exercised in Chrome with the authorised founder account. No repository scope
  was requested and no OAuth credentials are included in this evidence.
- The first browser form rejection was fixed without weakening session, role,
  origin, or CSRF checks. An unrelated inference failure followed on the
  retired model. [Cloudflare's deprecation notice](https://developers.cloudflare.com/changelog/post/2026-05-08-planned-model-deprecations/)
  names Gemma 4 as a replacement; [the Free plan still includes it](https://developers.cloudflare.com/changelog/post/2026-07-28-models-require-workers-paid/).
- At approximately 21:08 UTC, Cloudflare Worker version `39c6933f` returned a
  model-generated answer to a synthetic governance question through the actual
  signed-in browser form. The answer cited draft `BEN-06`, distinguished
  member-facing information, restricted steward operations and private casework,
  and limited GitHub records to non-sensitive, permission-appropriate material.
  No live records were used. The deployed dashboard patch and repository source
  share these runtime fixes; the additive repository health fields were not
  part of that dashboard patch.
- This proves one hosted model path, not broad accuracy or community readiness.
  Repeat on current-record boundaries, draft-only claims, creative mentoring,
  model failure/recovery, keyboard/mobile and the feature kill switch before
  widening access. No WhatsApp invitation was sent.
