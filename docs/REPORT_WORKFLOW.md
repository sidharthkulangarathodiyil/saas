# Keyline: first home report

The first-run experience was a dashboard with six competing setup tiles. It could send an agent to the match screen before the property connection was ready, implied every client had to match, and called people with email permission "ready" without checking the home or estimate. Delivery settings were buried on the permissions page. A missing address had no direct recovery action in the match list.

## Design decision

- **Today** is for follow-ups, live activity and key dates. **Home reports** is for the setup and delivery workflow. Specialist tools stay accessible under Clients.
- Give agents one clear next action: review a CSV before saving; connect property data if needed; resolve missing and uncertain matches; preview an exact client's report or a clearly labeled sample; deliberately enable delivery. The first eligible report need not wait for every client.
- Keep exceptions actionable. The client list separates searching, missing addresses, uncertain matches, unavailable estimates, permission issues, approval, and delivery holds. It uses the worker's verified-home and current-estimate predicates. An existing linked home isn't silently replaced.
- Treat "report ready" as the per-client prerequisites, not a delivery promise. Sending still has a due date, worker/provider checks and possible warm-up or account holds. Track acceptance separately; it isn't proof a homeowner read the report.
- Start with no sends in demo. Test isolated and confirm licensing/data availability and provider behavior before production.

## Pilot acceptance

Give five agents an export they have not memorized. With no walkthrough, ask each to import, correct one missing address, preview one eligible report and find the delivery controls. Target four of five completing unassisted in under five active minutes, excluding property feed approval and background matching. Record time, step-specific falloff, and whether anyone mistakes a preview, a match, or provider acceptance for a sent/read report.

After onboarding, test that the homeowner can read the estimate and identify what changed and who to contact, on phone, without opening a dashboard. Test with approved fixture accounts before any real pilot.
