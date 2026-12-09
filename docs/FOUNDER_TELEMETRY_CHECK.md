# Founder pilot telemetry check (before widening access)

This is an operator checklist, not a statement that deployed settings have
been verified. Run it on the isolated free founder Worker only. Do not change
a global setting or another app, enable paid telemetry, or add real data for
this exercise.

## Confirm what can receive the prompt

| Layer | Expected for this build | Hosted evidence to record |
|---|---|---|
| Ask form | POST body, no question or answer in the URL | Version and route only, never a cookie, body capture, or OAuth query string |
| App persistence | No transcript written to the application database; separate sign-in state and operational records exist | Binding names and schema review; do not export live records |
| Inference | Direct Workers AI call with `store:false`; the built-in replies do not call the provider | Provider path and model, not prompt/reply contents |
| Operational logs and traces | No application logging of prompt/reply content; platform invocation metadata is separate | Effective Logs/Traces flags, sampling, invocation-log setting, retention expectations and who may see them |
| Export, tail, cache and optional Gateway | No additional prompt store intended | Check the pilot has no unapproved forwarding, traces or cache path; mark unobservable settings as unverified |

Cloudflare can collect request metadata independently of the model option. Do
not infer that all telemetry is disabled from a source file, or that the provider's
entire retention policy is controlled by `store:false`. In particular, invocation
logs can include the URL; do not copy OAuth callback query strings into an audit.
Sources: [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/),
[Workers AI data usage](https://developers.cloudflare.com/workers-ai/platform/data-usage/)
and [AI Gateway logging](https://developers.cloudflare.com/ai-gateway/observability/logging/).

## Smoke check without real data

1. Record the deployed Worker version, model, time and settings reviewed. Do not
   record live roster or account identifiers.
2. While signed in, use one harmless synthetic creative prompt with a unique
   non-sensitive marker. Verify the answer and the signed-out access gate.
3. Check only already-approved app-controlled telemetry for that marker. Do not
   enable exports, tail streaming, tracing or extra logging just to search.
4. If the marker or unexpected stored prompt content is found, stop the rollout
   and identify the storage path before further prompts. If a setting cannot be
   inspected, record that gap rather than certifying a negative. If a search
   finds nothing, record exactly which sinks and time window were checked; it
   is not proof of provider-wide non-retention.
5. Verify both English and Spanish disclosures before any wider trial, then
   record public access unchanged and leave the human launch decision separate.
