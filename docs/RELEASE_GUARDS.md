# Keyline: release safeguards
These changes are staged for review, not a rollout.

## Staging checklist
1. Back up the database and run migrations 0030–0035 in numeric order. Migration 0030 refuses to merge duplicate brokerage workspaces. Investigate and resolve existing duplicates without moving client records automatically. Audit pre-existing team owners separately; the migration does not demote them.
2. Test solo and team membership with a staff-approved test brokerage. Verify explicit workspace selection, disjoint client books, office scope, and the transfer/remove flow with fixture users.
3. Test the import and review queue with one clean match, one uncertain address, a stale estimate, and no active ownership. A verified match and a fresh estimate are required; a linked address alone does not qualify. Manually confirm a proposed exact address/unit only after checking it.
4. Review feed permissions before staging any sold-data display. Unknown or board-derived purchase and closing figures are not disclosed as verified customer facts. Nearby sold rows require the authorized feed, approved homeowner account, and current terms. Demo records must not leave the demo.
5. Automatic home reports are paused after migration, including existing default-on settings. Test the email template and the consent centre first. The report worker sends home reports only; old area-report settings are not implicitly activated. An agent must deliberately enable reporting and each homeowner must be eligible on their chosen channel.
6. Email reports may contain the permitted estimate; texts require express SMS consent and an approved homeowner account. A text contains a sign-in link only, no property details, and there is no fallback to another channel. Test with provider sandbox credentials, not a real address book.
7. Simulate a rate limit, a confirmed provider rejection, and an ambiguous timeout. Confirmed throttling retries; known rejections can be requeued after correction; ambiguous receipts are held. Use the consent centre to reconcile manually against provider logs. Do not retry an unclear send.
8. Invite a small staging batch and verify per-recipient outcomes. Confirmed failures can be retried. Unconfirmed invite attempts remain protected from resending until expiry. The activity feed reports tracked opens, not proof the homeowner read the report.

The scheduler is based on elapsed 30 days after the last accepted send (60/90 days for an existing 2/3-period setting). This is not a guarantee of a send on the due day: consent, a verified match, valid data, configured provider, suppression and warm-up are still required.
