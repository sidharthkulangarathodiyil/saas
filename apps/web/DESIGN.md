# Keyline design rules (keep every screen matching)

## One source of truth
- Colours, radii, shadows, font: `app/globals.css` only. Never write a hex value or `style={{…}}` in a screen.
- Components: `components/ui/*` (shadcn/ui, Radix) and `components/keyline/*` (Orb, Page, Empty). Screens compose these; they don't restyle them.
- Icons: Lucide only (`lucide-react`), 20px in buttons, 24px standalone, stroke 2.

## Libraries and where they may be used
| Where | Use | Don't |
|---|---|---|
| App screens | shadcn/ui (Radix) + Animate UI / Motion Primitives for small motion | Base UI components (shadcn space) — different primitives, different focus behaviour |
| Marketing site | shadcn space blocks (hero, pricing, FAQ, testimonials), Magic UI effects, one React Bits background | Heavy effects inside the app |
| Moments | LottieFiles (licence checked per file, saved in `public/lottie/LICENSES.md`) | Lottie on every screen |
| Illustrations | Our generated orb/3D set; unDraw recoloured to `--primary` | Storyset (needs credit), mixing illustration styles |

## Easy-UX rules (from the spec)
1. One `Button variant="primary"` per screen. Everything else is secondary/ghost/link.
2. Tell, don't show data: one plain sentence first, numbers after.
3. No legal words on screen: "Can email ✓", "Don't call ✕"; details behind "Why?".
4. Two taps or fewer for any action.
5. Body text 16px; captions 13–15px; titles 32/24/20px.
6. Motion: 150–250ms, ease-out; nothing loops except the orb on empty/loading; respect reduced motion (global CSS does).

## Sizes
- Buttons: lg 56px (main), md 48px, sm 40px. Inputs 56px.
- Radius: sm 10, md 14 (buttons/inputs), lg 20, xl 28 (cards/sheets).
- Page widths: sm 576 (homeowner), md 768 (agent), lg 1024 (broker tables).

## Adding a component
`npx shadcn@latest add <name>` → it lands in `components/ui`. Then replace any colours it ships with our tokens (they already map: primary, secondary, muted, border, ring).
