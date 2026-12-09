# ADR 0001: Consent gate before every electronic message

**Status:** Accepted

**Context.** CASL implied consent from a purchase lasts 2 years; an electronic request for consent is itself a commercial electronic message. Most renewal targets closed 5+ years ago, so many have no valid basis. Sending anyway risks penalties and the agent's trust.

**Decision.** `cemPermission` (packages/core) runs before every email/SMS, including consent requests. With no valid basis the message is skipped (`skipped_no_consent`) and the contact is routed to consent recovery: an exempt call, or a mailed postcard with a QR opt-in. Personal/family exemptions require a per-contact attestation enforced in the database.

**Consequences.** Smaller initial email audience; consent coverage becomes a core metric and a selling point. Counsel must review the rules before launch.
