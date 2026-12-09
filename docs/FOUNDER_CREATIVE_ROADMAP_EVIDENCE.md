# Founder creative pilot: roadmap evidence, not sign-off

Review date: 2026-12-08. **Candidate:** `4159ede2d2619c0243932d9f17b022398cd08766`
(tree `55796e52ca9e4d1f08984083f1c1d768d0bf164c`). The new candidate is not hosted
or available to members. The earlier signed-in Cloudflare founder pilot
answered selected synthetic prompts. That does not verify this candidate or
grant cohort access. All statuses below remain open.

## A04: Member-facing B.E.N. companion

| Story | Evidence at this checkpoint | What still needs proving |
| --- | --- | --- |
| A04-01 | First-use disclosure and per-question consent in English and Spanish. The synthetic tester form has no founder privileges; the cohort switch defaults off. See [Worker tests](../tests/cloudflare-founder.test.mjs). | Browser and human acceptance of the exact hosted flow. Named tester access is not the eventual member or account-free route. |
| A04-02 | Context selects from 48 existing craft disciplines. Two local Qwen spot-checks on the candidate answered in the intended language and did not ask to see private work. See [coaching notes](CREATIVE_CONNECTION_PILOT.md). | Independently review craft advice with the deployed provider, validate project/resource guidance and rights; no qualified coverage across all disciplines. |
| A04-03 | An outage says no model answer was generated. If relevant, the separate B.E.N. Test stays optional, works without inference when directly requested, and collects no answers. | Name the human feedback/report route and its backup, check the real reporting experience and access separation. No urgent monitoring or casework. |
| A04-04 | Narrow synthetic examples test refusal, privacy, diagnosis requests, urgent patterns and unwanted contact. See [coaching tests](../tests/founder-creative.test.mjs). | Independent bilingual and inclusion review, nuanced and indirect requests, and real response quality. Pattern examples do not establish comprehensive risk detection. |

## A07: Evaluation and independent oversight

| Story | Evidence at this checkpoint | What still needs proving |
| --- | --- | --- |
| A07-01 | 57 draft craft prompts and 31 separate bilingual coaching fixtures, with no personal data or score of the person. See [bilingual bank](../evals/creative-connection-scenarios.json). | Coverage and relevance review before any wider cohort; model answers must be read, not judged from status codes. |
| A07-02 | [Local runner](../scripts/evaluate-founder.mjs) separates fixture mode and real loopback inference. The candidate passed 92 source tests and 47 tests on the standalone Worker. | Version-linked, independent hosted replay and audited CI evidence remain open. The local model is not the hosted provider. |
| A07-03 | [Review card](CREATIVE_REVIEW_CARD.md) records stop conditions separately from routing and availability; a hosted rollback procedure still needs rehearsal for this candidate. | A named human reviewer, backup, authority to halt expansion and verified rollback in the intended pilot. No approval follows from this file. |
| A07-04 | The fixture bank covers familiar boundaries in two languages and keeps separate semantic review criteria. | No independent disparate-treatment, privacy or abuse review signed off. Do not mistake sample behavior for coverage of new phrasings or groups. |

## M17: Multilingual and low-bandwidth inclusion

| Story | Evidence at this checkpoint | What still needs proving |
| --- | --- | --- |
| M17-01 | English and Spanish are the current founder pilot design languages. | Consult consenting members before claiming these are the right languages for a wider audience. |
| M17-02 | The candidate localizes the first-use founder form, provider errors and optional reflection. The tests check explicit language override and native labels. | Native-language editorial review and approved/versioned translations for operational and safety notices. |
| M17-03 | [Worker tests](../tests/cloudflare-founder.test.mjs) bound representative response pages to 8 KiB of HTML without external page assets. | Actual low-bandwidth browser test, including sign-in and failure paths; no offline/PWA implementation or storage guarantees inferred. |
| M17-04 | Native form labels, disclosure associations, document language and no-store response headers are tested. | Keyboard-only, screen-reader, mobile reflow and zoom validation in the intended browser. No accessibility conformance claim. |

For the pilot rather than member launch, the next gate is to verify
the exact candidate with real bilingual responses and the processing notice in the
isolated founder environment. Keep wider access off and roll back if replies
ignore a clear boundary, consent changes, or the access checks regress. A release
decision and a community invitation are separate human decisions.
