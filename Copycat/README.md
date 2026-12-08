# Copycat

Copycat checks whether a Solana token is the real thing or a copycat, and explains its risks in plain English before you buy. The brand is calm, sharp and honest: a security tool that anyone can trust, not a trading terminal. It stays simple: one lime colour on a charcoal ground, sharp corners, plain words.

## Voice

Copycat speaks like a calm friend who checked for you.

- Lead with the verdict, then the reason: "Copycat detected. This token uses the BONK name, but its mint address is not BONK's."
- Say what the evidence shows, never more. "Risk indicator", not "scam". "We found", not "we guarantee".
- Short sentences, everyday words. Explain jargon the first time: "mint authority (someone can still create more of this token)".
- Sentence case everywhere except check labels, which are uppercase `label` style.
- No hype, no exclamation marks, no emoji, no "to the moon".

| Do | Don't |
| --- | --- |
| "Unlisted. CoinGecko has no record of this token. That is not proof of a scam." | "WARNING!!! Unknown token, stay away!" |
| "Freeze authority is active. The creator can freeze your tokens." | "Freeze authority: true" |
| "Data unavailable" | Showing a missing check as a pass |

## Logo

The mark is a sharp, geometric cat head: two pointed ears, a masked face and a V-shaped chin. It is always one solid colour, with no gradients, glow or bevel.

- **On dark grounds** (`surface` dark): the lime mark, `copycat-mark-lime.svg`, or the `copycat-lockup-on-dark.svg` lockup.
- **On light grounds:** the ink mark, `copycat-mark-ink.svg`, or `copycat-lockup-on-light.svg`. Lime on white is too faint (1.5:1) for the mark.
- **On a lime fill:** the ink mark only.
- **App icon and favicon:** `copycat-app-icon.svg`, a lime mark on a charcoal square.
- **Clear space:** keep empty space around the mark at least half the mark's width.
- **Minimum size:** 16px tall for the mark, 24px tall for the lockup.
- Never stretch, rotate, outline, recolour outside these files, or put the mark on a busy photo.

`copycat-logo-original.png` is the founder's original artwork, kept as the master reference. The SVG files are flat single-colour versions traced from it.

## Colour

Dark is the default theme; light is for documents and print. Lime is the only brand colour. Use it sparingly so it keeps its meaning: the mark, one primary button per view, and the Verified verdict.

- Grounds: `surface` for the page, `surface-raised` for cards and the scan box, `line` for hairlines.
- Text: `ink` and `ink-muted`. Lime text is `lime-text`, never `lime` on a light ground.
- Text on a lime fill is always `on-lime`.

## Verdicts

Every scan ends in one verdict. Each verdict always shows its word, an icon and its colour together, so colour is never the only signal.

| Verdict | Text and icon | Badge ground | Meaning |
| --- | --- | --- | --- |
| Verified | `lime-text` | `lime-soft` | The mint address matches CoinGecko's listing |
| Copycat detected | `danger` | `danger-soft` | Same name or symbol as a listed token, different mint address |
| Unlisted | `unlisted` | `unlisted-soft` | No CoinGecko match. Not automatically unsafe |
| Caution | `caution` | `caution-soft` | Listed or unlisted, but security checks raised warnings |

Risk labels reuse the same colours: Low is `lime-text`, Caution is `caution`, High is `danger`.

## Type

Geist for everything, Geist Mono for addresses and numbers. Both are free on Google Fonts; load Geist 400 and 600, and Geist Mono 500.

- `display` for the one landing headline, `title` for the verdict line, `heading` for report sections, `body` for explanations.
- `label` (uppercase) names each security check: MINT AUTHORITY, LIQUIDITY.
- Every mint or wallet address is `address` (mono), shortened in the middle when space is tight: `DezX...B263`. Show the full address on hover or in the report header.
- Raw values beside a check use `figure`.

## Shape and layout

- Corners stay sharp, echoing the mark: `radius-sm` for badges and inputs, `radius-md` for buttons and cards. `radius-lg` only for the app icon.
- Borders, not shadows: cards are `surface-raised` with a `line` hairline.
- Spacing runs 4, 8, 16, 24, 32, 48 (`space-1` to `space-12`). Card padding is `space-6` on desktop, `space-4` on mobile.
- Keyboard focus: a 2px `focus` ring with a 2px offset.

## Iconography

Simple line icons at 1.5px stroke, square ends, on a 24px grid, drawn in the verdict or text colour. Use one icon per meaning: check for Verified, cross for Copycat, triangle for Caution, question mark for Unlisted. No illustrated mascots; the mark is the only cat.
