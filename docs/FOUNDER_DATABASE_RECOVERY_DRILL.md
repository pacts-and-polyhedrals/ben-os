# Founder database recovery rehearsal (P04)

The test uses two disposable in-memory SQLite databases and invented identities.
It exercises the same versioned SQL schema used by the founder pilot, not a
Cloudflare D1 or live backup. It proves restore ordering, foreign keys,
preservation of the synthetic progress and audit rows, and absence of session
and OAuth state restoration. No data is read from or written to the live service.

Run locally: `node --test tests/founder-recovery-drill.test.mjs`.

## Before a hosted recovery drill

1. Document the data owner and approved operator, purpose, retention, rollback
   target, and the exact Worker/DB boundary in a private operations record.
   Confirm an isolated free disposable environment and use synthetic data only.
2. Compare schemas, review any exported fields before writing, and test
   restoring by identity reference before progress and audit. Do not export
   private prompts, casework, OAuth state, session hashes or credentials.
   Do not use this rehearsal as instructions to copy real user records.
3. Verify read-only health and passwordless sign-in for synthetic test
   identities only through approved routes. Old cookies must not restore
   access. Registration remains off. Check integrity and counts with no
   real contact details in logs.
4. Stop if a production binding, charge, unfamiliar data or credentials appear.
   Delete only explicitly approved disposable test resources, not originals.
   Record the hosted evidence separately from this local rehearsal.

This is a partial engineering check under P04. It does not close the hosted
backup/restore gate, approve retention rules, or certify production readiness.
