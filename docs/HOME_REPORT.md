# Keyline: the 30-day home report

Brokerages and agents pay to send homeowners one clear, branded valuation and market update. The homeowner report is the product; the agent workspace exists to enroll a household and keep delivery healthy.

## Report-first preview

- `/report-preview` uses fictional data, with no auth, database, worker, or delivery provider involved.
- Approved homeowners at `/home` see the same design using their existing tenant-scoped valuation history. They do not see the sample market data.
- The monthly email renderer uses the same hierarchy, an inline-styled layout, and a text fallback. The existing send gate, opt-out links, and routing remain in place.
- The agent landing screen puts a filterable report ledger and delivery counts first, with navigation on the left and recent sends and approvals on the right. The ledger shows up to 20 home reports per day in the 30-day window, and email opens are tracking signals, not delivery confirmation. The route `/workspace-preview` uses the same shell and fictional activity. The previous client signals screen remains at `/today/signals`.
- Auth screens show a clearly labelled sample report in place of the call dashboard. Authentication itself is unchanged.

## Visual direction

Keep the homeowner report white and editorial. Scope the espresso-and-copper theme to the agent dashboard and its sample route. The warm lighting belongs around the interactive send chart and the homeowner report stack, not every panel. Keep the agent workspace operational: one ECharts area chart for actual sends, a report ledger, a preview built from the same sample data as the homeowner report, and a focused review queue. Reserve directional light and restrained shadows for places where they help the hierarchy. Keep navigation and filters flat, without capsule tabs. Chart totals use sent reports and tracked opens; no open tracked does not mean the report was unread. Date filters work by keyboard, and chart and Motion transitions honour reduced-motion preferences. For people, properties and testimonials, use authentic approved photography; never manufacture a client or use unrelated imagery as the subject property. Use original SVG and selective 3D only for abstract graphics.

## What still needs to ship

1. Agent flow: add a homeowner, verify the address and owner, record consent and channel preference, then preview the first report. The agent list should show only ready, needs review, due, and sent.
2. Rollout: the existing worker reserves one slot per calendar month and sends via Postmark. For a true 30-day schedule, store the next due date per enrollment, reserve by enrollment and due date, and move the next due date only after confirmed delivery. Preserve deduplication on retries and gate every send again against current consent. A channel preference is not consent and is not permission to automatically fall back to another channel.
3. SMS: send a short branded link rather than value or address in the message. Keep the report behind homeowner authorization or a separate, purpose-bound report token. Never reuse an opt-out token as the credential for a full report. Verify link expiry and provider callbacks in staging with synthetic contacts.
4. Data: wire authorized local market aggregates separately from the homeowner's estimate history. Show the area, property type, period, source and a minimum sample check. Omit unavailable data instead of inventing it. Set the model's review threshold from validation against held-out sales, not a design choice; leave the current valuation algorithm unchanged until that evaluation is available.

No live client messages are needed to review this slice.

The Report Desk uses a homeowner setup dialog with the existing agent sign-up link or CSV import. It does not send invites. The right rail shows up to three pending homeowner approvals, scoped to the acting agent, and links to the existing review workflow.

The dashboard exposes the same sample report as web or email. The email preview uses the production renderer with public demo data and never calls a mail provider. The only onboarding entry point is the Add homeowners dialog. Clicking a review row takes the agent to that request. Chart, rows and preview transitions respect reduced motion.

## Product flow: brokerage to homeowner

1. The broker invites agents through the existing team page. Use role permissions and seat management; never put one agent's book in another's workspace.
2. Agents import names, consent evidence where available, and property details. The setup screen counts imported clients, homes linked, matches in progress, cases for review, and available estimates directly from the tenant-scoped book. “Estimate available” is not approval to send.
3. Distinguish a linked address from a high-confidence match. Send ambiguous matches to a review queue; carry the source, date, and permitted use of property facts, purchased price, comps, and valuations into the homeowner profile. Do not expose closed-sale facts except where an applicable feed agreement permits the intended surface. Validate estimates against held-out sales; AI may explain verified inputs but should not invent a sale price or match.
4. Preview the branded email and web report before the first send. The existing calendar-month email job is not an exact 30-day schedule. Track delivery, recorded opens, clicks, portal views, and explicit requests separately, with a higher priority for replies or requests than opens. Birthday and property anniversary reminders are a separate feature: use customer-supplied dates and verified closing dates, preserve missing dates as unknown, and do not derive birthdays from MLS.
