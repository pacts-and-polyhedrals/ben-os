# Founder cohort access proposal (not enabled)

The people in the early founder WhatsApp group may be B.E.N. testers without
being software admins. Group membership alone does not grant access. This
proposal does not approve an invite, add an account, or change the current
founder-only deployment.

## Smallest next release

- Keep the operator role and the conversation tester role separate. An operator
  can access the founder board; a tester can use only the optional reflection
  and coaching surfaces. No tester may see or update founder tasks, private
  records, account counts, logs or provider details.
- Default to disabled until Ben confirms named opt-in testers, a human reporting
  contact and whether GitHub sign-in is acceptable for the cohort. If not,
  decide on a minimal identity alternative before building it. Keep public
  registration off.
- When enabled, use individual allowlisting and revocation rather than a shared
  credential or a public invitation URL. Sign-in does not grant repository
  access. Recheck role on every request, including before inference, and preserve
  rate limit, anti-forgery checks, restricted origin, expiry and sign-out.
- Share the link privately only after approval of audience and wording. No
  automatic WhatsApp reading, no transcript collection, no bot credentials and
  no continuous collection of group or member activity.
- Collect optional feedback on whether someone made something, asked for help
  or arranged to make something together. Do not require the full conversation,
  a wellbeing disclosure or a rating of the person.

## Before enabling access

1. Prove signed-out and unapproved identities cannot use the form or founder board.
2. In a disposable test with synthetic identity only, prove a tester can use the
   conversation, cannot view or write the board or see private fields, and loses
   access when removed even with an unexpired session. Test explicit cross-role
   conflicts, kill switch and signed-out links.
3. Verify real hosted English and Spanish examples, no pressure after a decline,
   crisis cue response, no inferred diagnosis, and no substituting B.E.N. for
   human relationships. Independent human review is separate from developer QA.
4. Agree a small opt-in roster, human reporting contact and backup, pilot
   expectations, a short feedback prompt and stop conditions. Then ask for an
   explicit launch decision. No invitations are implied by approving this plan.


## Disabled implementation candidate

The separate `/pilot/ask` route is absent unless the cohort switch is explicitly
enabled with a non-empty allowlist. Leave both settings unset in the deployed
founder-only pilot. In a disposable test, `BEN_COHORT_ACCESS=enabled` and
`BEN_COHORT_GITHUB_IDS` (comma-separated numeric GitHub IDs) enable the route.
Existing founder/steward roles retain operator precedence and use the existing
dashboard. Testers get no draft-policy retrieval or founder board access. Removing
an identity or switching off the flag blocks the next request from that session;
the pilot does not promise retroactive cancellation of an already running request.
Do not enable cohort access or collect real IDs until the launch gates above are met.
