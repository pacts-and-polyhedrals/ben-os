# Creative coaching source intake

This is an intake ledger, not a training corpus or clinical sign-off. Direct links are for human review; the Worker does not fetch these sites, send them prompts, or ingest their text.

| Source checked December 8, 2026 | Appropriate use | Limit |
| --- | --- | --- |
| [CDC training resource on SAMHSA's six principles](https://stacks.cdc.gov/view/cdc/56843) | Cross-check the Imagi-Nations baseline. Verify that the interface offers choice, explains limits, and allows people to stop or choose human support. | Link and use original implementation notes. This does not certify B.E.N. as trauma-informed care. |
| [WHO Europe arts and wellbeing scoping review](https://www.who.int/europe/publications/i/item/9789289054553) | Background for a curator on why voluntary creative activities are worth exploring. | Link only. A scoping review across varied settings does not validate a specific B.E.N. exercise, promise benefit, or turn coaching into treatment. |
| [The Met Open Access](https://www.metmuseum.org/hubs/open-access) | Curate individual CC0 art objects for observation and techniques in existing craft packets. | Confirm the specific work and media are marked Open Access. Write original prompts and retain the object credit and URL. Do not import the surrounding website text, logos, or unrelated images. |
| [Smithsonian Open Access FAQ](https://www.si.edu/openaccess/faq) and [terms](https://www.si.edu/termsofuse) | Expand sources for object study after per-object review. | Confirm CC0 on the media itself, not just its metadata. Consider the cultural context and other rights; skip sensitive or culturally restricted items. |

## One packet at a time

1. Pick one specific technique and a willing curator, not a broad collection scrape. Find an appropriate example and record object ID, permalink, maker or attribution, rights label, and review date. If the evidence is ambiguous, link for review rather than ingest.
2. Write a small original exercise. Include an accessible or low-material variation and an option to work alone. Peer versions should be freely declined by both participants, require no explanation, and avoid pressure to show or send the work.
3. Test with synthetic English and Spanish prompts: normal technique, someone declining company, someone only wanting to be heard, and a case needing immediate human help. Keep claims about a model's answer separate from claims about an activity's effectiveness.
4. Record reviewer, exact source and exercise revisions, any concerns, and approval before adding the record to the model's curated sources. Do not accept raw chat logs, member photos, case histories, or files that a member has not opted to share.

## Tool decision

Keep the existing Node tests and llama.cpp loopback evaluator as the immediate
route. Neither requires a third-party review account. [Argilla](https://github.com/argilla-io/argilla)
(Apache-2.0) is a potential separate, self-hosted reviewer queue if curator
volume requires it. Before adoption, test with synthetic records only; review
the network and storage configuration, access control and deletion, and get a
human decision on who can review what. Do not import it into B.E.N. now or claim
a rights review for any data merely because the tool has a licence.

The [three-band sky review packet](creative-packets/watercolour-opensky-source-review.md)
applies the intake process to one object and one bilingual activity. It is
awaiting craft and language review and is not included in the model context.
