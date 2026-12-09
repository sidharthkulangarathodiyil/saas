# Keyline

Keyline helps Canadian REALTORS® know which past clients are renewing, who can afford to move, and who they may legally contact. The design is white, calm and precise in the app, and warm and friendly in anything a homeowner sees. One signature element ties the two together: the glassy magenta-orange-violet **orb**.

This system is inspired by the clarity of homeowner-report products such as Homebot, but every mark, illustration and layout here is Keyline's own. Never use another company's name, logo, artwork or screenshots in Keyline materials.

## Content fundamentals

- **Plain, warm, specific.** "Your renewal looks like April 2027." not "Unlock powerful mortgage insights."
- **Canadian English**: neighbourhood, centre, colour. Money as `$1,084,000` or `$1.08M` in tight spaces; never "1.08M" without the dollar sign.
- **Estimates are ranges.** Show the range and its source in a caption: "$1.04M to $1.14M · from 12 recent nearby sales". Never "your home is worth".
- **Sentence case everywhere**, including buttons and labels. No exclamation marks in the app; one allowed in homeowner marketing.
- **Legal words stay short and visible**: "Text allowed", "Call after DNCL check", "Postcard only". The long explanation lives in a tooltip or the detail panel.
- Mortgage content is informational: "a good moment to review your options", never advice or rate quotes.

## Visual foundations

**White first.** Screens are `surface-0` with cards outlined by `line` and lifted by `shadow-card`. Use `surface-50` for quiet panels, not grey boxes.

**Colour is meaning, not decoration.**

| Token | Means |
|---|---|
| `magenta` / `magenta-strong` | Priority, the primary action, the key figure |
| `violet` | Calls, links, focus |
| `orange` | Warmth in graphics and print; mail/postcard channel tint (`orange-50` + `orange-deep`) |
| `positive` | Value or equity up (always with an arrow) |
| `warning` | Needs attention (consent expiring, DNCL check) |
| `plum` | Deep blocks: print backs, footers |

**The gradient** (`.kl-gradient`) is magenta with orange glowing from the lower left and violet from the upper right, like light through glass. Use it only for: the orb, one hero accent per marketing page, the primary marketing button, and print highlights. Never on app backgrounds, cards, tables or charts' areas.

**Type**: Poppins 400 / 500 / 600 only. Numbers use `font-variant-numeric: tabular-nums` in tables. Styles: `display`, `number-xl`, `h1`, `h2`, `h3`, `body`, `small` (13px minimum), `label`.

**Shape**: generous, soft radii (`radius-md` 14px buttons, `radius-lg` 20px cards, `radius-xl` 28px hero and print). Pills for badges and avatars. Shadows are soft and lavender-tinted (`shadow-card`, `shadow-float`); `shadow-glow` is reserved for the orb and the hero CTA.

**Spacing**: 4px base. Cards pad `space-6` (desktop) / `space-4` (phone); sections are `space-8` apart.

## The orb

The orb is Keyline's assistant: it speaks for the AI text-back helper, greets homeowners on the portal and appears on print. It has two soft white eyes and no mouth. Rules:

- One orb per screen, never smaller than 32px or larger than 200px on screen.
- It may say short things in a speech bubble (`.kl-bubble`): "Hello!", "Your update is ready."
- It never delivers bad news, legal text or numbers; those belong to the agent's voice.
- It floats gently (4s, 6px) only when idle, and never under `prefers-reduced-motion`.

## Illustration

Flat, geometric houses and neighbourhoods built from a few shapes, filled with `surface-50`, `surface-100`, `line` and one gradient or magenta accent (a door, a window glow). Soft ground shadow, no outlines heavier than 1.5px. No stock photos of houses in the app; print may use the client's own listing photo when the agent supplies it.

## Iconography

2px rounded-stroke line icons on a 24px grid (Lucide-style), drawn in `ink` or `ink-muted`; channel icons (phone, message, mail) take their badge colour. No emoji, no filled icon sets, no icon inside every card title.

## Print materials

| Piece | Trim | Bleed | Notes |
|---|---|---|---|
| Door hanger | 3.5 × 8.5 in | 0.125 in | 1.25 in hole, 0.4 in from top; QR at least 0.8 in |
| Postcard | 6 × 4 in | 0.125 in | Canada Post addressed admail; keep the address panel on the back right half clear |

Every printed piece carries the agent's name, "REALTOR®" designation where applicable, and the brokerage name (provincial advertising rules), plus a QR to the homeowner portal. The QR landing page records **express consent** with its exact wording before any email or text is sent (CASL). Print at 300 dpi, CMYK, keep text 0.2 in inside trim.

## Avoid (the "AI-made" look)

- Rows of identical cards each with a pill, a bullet list and five buttons.
- Gradients on backgrounds, cards or charts; purple-blue gradients; glassmorphism panels.
- Emoji, icons in every heading, left-border accent cards, ALL-CAPS eyebrows.
- Long explanations repeated on every screen; say it once, link to detail.
- More than one magenta element competing on a screen.
