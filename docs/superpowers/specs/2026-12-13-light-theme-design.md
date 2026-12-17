# Light and dark themes for meduxa.ai

Status: approved. Stage 1 built, uncommitted (2026-12-13); stages 2 to 5 follow the amended plan.
Branch: `feat/light-theme` (from `origin/main` @ 26ab07d), worktree `~/dev/medboard-landing-theme`.

> **Review amendments, 2026-12-13.** This doc was checked against the repo at 26ab07d and
> the plan (`docs/superpowers/plans/2026-12-13-light-theme.md`) follows the amended text.
> Owner decisions are unchanged. Every changed passage is tagged **[amended]**; the list and
> the measurements behind it are in "Review amendments" at the end.

## Intent

Visitors get a site that matches their device (light or dark) and can switch. With no
device preference, the site is light. Scope is this repo (`meduxa.ai`) only. The app
(`app.meduxa.ai`) already has both themes and is not touched.

Design read: medical exam-prep marketing site for Israeli residents, mostly on phones,
calm and clinical. This is a preserve redesign: same brand, type, layout and copy; only
color changes, plus one new control.

## Owner decisions (2026-12-13)

| Question | Decision |
|---|---|
| Surface | Marketing site only |
| Themes | Two full themes. Light: whole page light. Dark: whole page dark, including today's white sections |
| Hero in light | Same video under a light veil. **Refined 2026-12-13: the veil is the app sign-in screen's wash** (`.mbauth-bg::after` in the app: cyan dot grid over `#F0F6FA` at 0.955 / 0.93 / 0.965) |
| Pages | All, in stages; the toggle ships when every page supports it |

## Non-goals

No layout, copy, type, spacing or motion changes. No new fonts, libraries or build step.
No third "system" button state. No new OG images.
Added 2026-12-14: links into the app carry the theme (see README).

## Behaviour

| Rule | Detail |
|---|---|
| Saved choice | `localStorage.mx_theme` = `light` or `dark`; always wins |
| No saved choice | `matchMedia('(prefers-color-scheme: dark)').matches` gives dark; anything else, light |
| Device changes while open | Followed live, only when nothing is saved |
| Toggle | Flips the theme. If the new theme equals the device's, the saved key is removed (the visitor follows the device again); otherwise it is saved |
| Storage blocked | Follows the device; the toggle works for the current page |
| Back/forward cache, other tabs | Re-applied on `pageshow` and `storage` |
| No JavaScript | Today's mixed design, unchanged |

## Approaches

1. **Color tokens (chosen).** Replace hardcoded colors with CSS variables defined in one
   `theme.css`. Most editing, but one source of truth, and the refactor can be proven
   invisible before any theme is switched on.
2. Override stylesheet: `html[data-theme=light] ... !important` over the 174 inline styles.
   Fast for one page, unmaintainable across 38, and breaks silently on copy edits.
3. CSS `filter: invert()`. Ruins photos, video, brand violet and contrast.

## Design

### Two files, loaded by every page

- `/theme.js`: a small **blocking** script in `<head>`, before stylesheets, so there is no
  flash. Resolves the theme, sets `<html data-theme>`, sets `<meta name="theme-color">`,
  wires `[data-theme-toggle]`. **[amended]** The tag goes after `<meta charset>` (the
  charset must stay in the first 1024 bytes) and before the first stylesheet link. The
  production CSP is `script-src 'self' 'unsafe-inline' ...` and is sent only on the
  `meduxa.ai` host, so a same-origin file is allowed, and a preview deploy cannot prove
  anything about CSP. It is a classic script like `answer-counter.js`: it puts
  `MeduxaTheme` on `window`, and the tests load it with `node:vm`.
- `/theme.css`: tokens only. **[amended]** Generated from `scripts/theme-tokens.json` by
  `scripts/theme-build.mjs` (with `--check` in CI), like the other generated files here.

### Bands

Today a page alternates ink sections and paper sections. **[amended]** The band is carried
by the **token name**, not by a class on the section: every token is `--mx-ink-*` (sits on
a dark ground today), `--mx-paper-*` (sits on a light ground today) or `--mx-fixed-*` (same
in both themes: white on the violet button, brand gradients). All of them are defined once
on `:root`. A theme re-values one family:

| State | `--mx-ink-*` tokens | `--mx-paper-*` tokens |
|---|---|---|
| No `data-theme` (no JS, and all refactor stages) | today's dark values | today's light values |
| `data-theme="light"` | light values | today's light values |
| `data-theme="dark"` | today's dark values | dark values |

Separation between neighbouring sections in one theme comes from two grounds (base and
alternate) alternating, not from flipping the theme.

**[amended]** Why not `.band-ink` / `.band-paper` classes with shared names: with one
value per token on `:root`, a tokenized file can be turned back into the original text by a
script, so "nothing changed" is proven for every state (hover, focus, answered, every media
query, script-written styles), not only for what a screenshot happens to show. Class-scoped
tokens depend on the DOM ancestor and can only be checked in a browser. Name-scoped tokens
also need no markup on nested surfaces (a dark card inside a light section), on `body`, the
consent banner, or the 111 inline-styled elements of each homepage.

Every colored surface is covered the same way: nav, mobile menu, footer, page wrapper and
`body`, the single-surface pages (404, legal, Academy). Specialty pages are ink from top to
bottom; a block that must alternate in light gets its own ground token (two tokens may hold
the same value today).

**Exact values first.** In the no-theme state tokens hold today's colors exactly, including
near-duplicates (the specialty template has four text levels, the homepage 66 distinct hex
and 77 rgba values). Where one role has several shades today, it gets several tokens. No
normalizing during the refactor; that is what keeps stages 1 to 4 invisible. (Builder's
call, not an owner decision.)

**[amended]** Existing variables stay where they are and become aliases
(`--cyan: var(--mx-ink-accent-fill-1)`). They cannot move into one file: the same names hold
different values in different page families (`--line` is `#153650` on specialty pages and
`#1e4a6e` in `academy.css`; `--cyan` is `#22D3EE` and `#67e8f9`; `--violet` is `#4A38C9` and
`#a78bfa`), and the palette names below (`--border`, `--text`) are already taken. New
tokens use the `--mx-` prefix so nothing collides.

**[amended]** `<meta name="color-scheme" content="dark">` (template, exams, sources pages)
and `color-scheme:dark` in `academy.css` **stay**. Removing them in stages 1 to 4 would turn
scrollbars, form controls and the page canvas light on those pages, which is a visible
change, and the no-JavaScript state needs them afterwards. Stage 5 adds
`html[data-theme="light"] { color-scheme: light }` and the dark twin in `theme.css`; a CSS
`color-scheme` on the root overrides the meta tag.

### Palette (existing brand values wherever possible)

The table is the target for the themed states, grouped by role. **[amended]** These 14
rows are roles, not the token list: the site has 91 distinct hex and 106 distinct rgba
values today, so there will be roughly 200 tokens. Each token records its role, and stage 5
gives it the role's value (keeping its own alpha) unless it is listed with an explicit one.

| Token | Light | Dark |
|---|---|---|
| `--bg` | `#F0F6FA` | `#061225` |
| `--bg-alt` | `#FFFFFF` | `#081D3A` |
| `--surface` (cards) | `#FFFFFF` | `#0B2545` |
| `--border` | `#E2E8F0` | `#1E4A6E` |
| `--border-control` | `#64748B` | `#5B87A8` |
| `--text` | `#0F172A` | `#E2F4FD` |
| `--text-muted` | `#475569` | `#B8D4EA` |
| `--text-faint` | `#5B6B80` | `#7DA2C4` |
| `--accent-text` (cyan) | `#0E7490` | `#22D3EE` |
| `--accent-fill` (dots, bars) | `#0E7490` | `#22D3EE` |
| `--ai-text` (violet) | `#4A38C9` | `#A78BFA` |
| `--ok-text` | `#0F766E` | `#5EEAD4` |
| `--bad-text` | `#B91C1C` | `#FCA5A5` |
| `--soon-text` (amber) | `#92400E` | `#FCD34D` |

Measured **[amended, re-computed]**: every light ink above is at least 4.92:1 on both
light grounds (the lowest is `--accent-text` on `#F0F6FA`; the doc said 4.99); every dark
ink at least 5.65:1 on `#061225`, `#081D3A` and `#0B2545`. `--border-control` passes 3:1
everywhere: 4.37 and 4.76 in light, 4.01 to 4.88 in dark. The brand split stays: cyan is the learner's data, violet is the system
acting. The violet primary button (white on gradient) is identical in both themes.
Band-specific extras (loop accents, comparison icons, card shadows) get their own tokens
in the same file. Light shadows are navy-tinted and faint, never the dark-theme ones.

### Hero in light

- **[amended, owner 2026-12-13]** Veil: the app's sign-in wash, copied: a 1px cyan dot
  every 22px (`rgba(14,116,144,0.14)`, which is the app's `color-mix(in srgb,#0e7490 14%,transparent)`)
  over `linear-gradient(165deg, rgba(240,246,250,.955) 0%, .93 60%, .965 100%)`. It replaces
  the earlier "0.90 to 0.93, fading to solid" veil. It is one `html[data-theme="light"] .hero-overlay`
  rule on the two homepages, written with tokens (plan, Task 9).
- Over pure black footage at the lowest stop (0.93) the worst case is 14.0:1 for `--text`,
  5.95:1 for `--text-muted`, 6.1:1 for `--ai-text`, 3.7:1 for `--border-control`.
  `--accent-text` (4.21), `--text-faint` (4.27) and `--ok-text` (4.30) fail, so hero text
  outside the question card uses its own tokens in light: small cyan `#155E75` (5.7:1),
  faint text the `--text-muted` value, the live-track chip `#115E59` (6.0:1; 4.9:1 on its
  tint). The question card is a solid card and uses the palette.
- Known cost: under this wash the video is 3.5 to 7% of each pixel, a faint texture, as in
  the app. The owner chose that look. "No video in light" remains a one-rule fallback and
  the owner's call. Captures and screenshots in the plan do not serve the video, so this is
  judged on a local server or the preview.
- The question card becomes a light card: white surface, hairline border, soft shadow.
  Its states (selected, wrong, correct, tutor box, chips) use the tokens above.
  **[amended]** Colors that the page script writes with `style.cssText` stay there and
  reference tokens (`var()` works in `cssText`); no new classes are needed.

### Toggle

- Header, next to the language link, 44x44, same frame as the menu button. Sun in dark,
  moon in light (same icons as the app). Accessible name states the action, in the page's
  language ("מעבר למצב בהיר" / "Switch to light mode").
- Must fit at 360px wide. If it does not, it moves to the top row of the mobile menu under
  420px.
- Legal pages get it in their header. The 404 page has no header, so it gets the theme but
  no button.
- **[amended]** The button ships with the `hidden` attribute and `theme.js` removes it, so
  without JavaScript there is no dead control.
- Switching is instant; no color transition.

### Other pieces that carry color

- `answer-counter.js` injects dark-only CSS (live answer counter); it moves to tokens, or it
  would be nearly invisible on the light hero.
- Focus rings: `--focus-ring` and `--focus-gap` are set for ink on `:root` and overridden by
  section id. They become band tokens.
- SVG `fill="#..."` / `stroke="#..."` attributes (52 on each homepage). **[amended]** The
  attribute stays and the element gains `data-mx-fill="<token>"` (or `-stroke`, `-stop`);
  `theme.css` carries `:where([data-mx-fill="<token>"]) { fill: var(--<token>) }`. A class
  would raise specificity above rules that beat the attribute today; `:where()` has zero
  specificity and `theme.css` loads first, which is how a presentation attribute already
  behaves. The ratchet allows a hex in an SVG attribute only next to its `data-mx-*`.
- Four hand-built sources pages (cardiology, nephrology, family-medicine, geriatrics) have no
  renderer and are edited by hand.
- `academy/medical-finals.css` moves to tokens too.
- CI's `--check` loop misses `orthopedics` sources; stage 3 adds it.

Consent banner (`consent.js`, today white only) gets a dark variant. Academy pages
(`academy.css`, today `color-scheme:dark`) move to the tokens. **[amended]** `ph.css` has no
color values (icons use `currentColor`), so it is not touched. The four Academy pages have
no `<meta name="theme-color">`; `theme.js` creates one there. A shared file is tokenized
only in the stage where the last page that loads it gets `theme.css`: `answer-counter.js`
in stage 2 (homepages and specialty pages), the Academy stylesheets in stage 3,
`consent.js` in stage 4 (all pages). Generated
pages are changed in their templates and renderers, then re-rendered: `specialty.template.html`,
`exams.template.html`, `render-tracks.mjs`, `build-sources-page.mjs`. `design-system/src/styles.css`
gets the new tokens. `theme.css` and `theme.js` get the same cache rule as other static files
(Vercel default, revalidated).

## Rollout

Every stage is a separate PR. Stages 1 to 4 change **nothing visible**, because
`data-theme` is never set until stage 5.

| Stage | Content | Proof |
|---|---|---|
| 1 | `theme.css`, the tools; tokenize `index.html` and `en/index.html` | **[amended]** The three checks below |
| 2 | Specialty template and the 9 pages, `answer-counter.js`; **[amended]** the 5 generated sources pages are re-rendered too (they copy the track page's `<head>`) | Same, plus `render-specialties --check` and the sources `--check` runs |
| 3 | Sources, exams, academy pages | Same, plus the other `--check` commands |
| 4 | Legal, contact, connect, 404, consent banner | Same |
| 5 | `theme.js`, light and dark values, toggle, light hero. Preview deploy, owner looks, then merge | Full QA below |

**[amended] What "nothing visible" is proven by.** Two screenshot runs of the *same*
commit were compared on 2026-12-13: only one of four was byte-identical (PSNR 62 to 97 dB on
the others: video frame, entrance animations, the live counter). A pixel comparison can
neither pass reliably nor catch a hover color. Stages 1 to 4 are proven by:

1. **Text round trip (the proof).** `scripts/theme-tokenize.mjs verify --base <merge-base>`
   replaces every `var(--mx-*)` with its `:root` value, drops `data-mx-*` attributes and
   the `theme.css` link, writes colors in one canonical spelling on both sides, and requires
   the result to equal the file at the base commit, byte for byte. This covers every state
   and every breakpoint because it compares the source, not a rendering.
2. **Computed-style sweep (the cross-check for cascade order).** `scripts/theme-sweep.mjs`
   drives the installed Chrome over its DevTools port with Node's built-in WebSocket (no
   dependency), and records 26 color-bearing computed properties of every element and
   pseudo-element at 375, 768 and 1440, with and without reduced motion, in the idle state
   and after scripted interactions (question answered wrong and right, mobile menu open,
   FAQ open, consent banner). Before and after must be equal. Prototype result: 5,398 entries
   on the homepage, identical across two runs of the same tree, a one-unit color change was
   caught, a hover-only change was not (which is why check 1 is the proof).
3. **Screenshots for people.** Side-by-side images and an ffmpeg difference image, attached
   to the PR. Informative, not a gate.

## Testing

- `scripts/theme.test.mjs`: resolve rules (saved, device dark, device light, no support,
  bad stored value); every HTML page loads `theme.js` and `theme.css` (stage 5).
- Ratchet: no raw hex colors in a page's styles outside `theme.css`, with a short
  allowlist (logo SVG, brand gradients). The list only shrinks. **[amended]** Also: every
  `var(--mx-*)` used anywhere is defined in `theme.css`, and every page that loads a
  tokenized file links `theme.css` before it.
- **[amended]** Browser contrast audit, stage 5: for every text element in both themes,
  computed color against the composited ground. A token given the wrong band (an ink token
  on a paper element with the same value today) passes every stage 1 to 4 check and only
  shows up here, so this audit is a gate, not a spot check.
- Contrast test: reads `theme.css`, asserts text pairs at 4.5:1 and control borders at 3:1.
- Browser, stage 5: both themes at 360, 768 and 1440, Hebrew and English; hero question
  answered wrong and right; mobile menu; consent banner; reload shows no flash; forced
  colors; reduced motion.

## Risks

- Most visitors on a light device will see a light site, where today they see a mostly dark
  one. This changes the first impression of the brand and may move signup rate. Rollback:
  revert stage 5 only.
- A visitor who chose light here lands on the app's dark login screen (different origin,
  different rule). Follow-up in the app repo if wanted: its login default follows the device.
- Open branches in this repo that edit page styles will conflict with stages 1 to 4.
  Keep those stages short-lived. **[amended]** Checked 2026-12-13: PR #125 (32 files, 175
  lines of `specialty.template.html`, both renderers), PR #124 (template, new `pricing.css`
  and `pricing.js` with their own colors), 37 uncommitted files in `~/dev/medboard-landing`
  (footer edits on every page), uncommitted `index.html` in `~/dev/medboard-landing-how`.
  Because tokenizing is a script plus a map, a conflict is resolved by taking the other
  side's file and running the script again, not by hand-merging.
- **[amended]** PR #108 (open since 2026-12-04) adds its own light mode to Academy: it sets
  the same `html[data-theme]` attribute from `academy-theme.js`, with its own key
  (`meduxa-academy-theme`), dark by default, and its own button. Merged next to this design,
  two scripts would write one attribute with two rules. Needs an owner decision; the plan
  assumes #108 is closed in favor of this work and its light values are reused for Academy.
- **[amended]** The ratchet warns, without failing CI, until PR 4 (owner, 2026-12-13); from
  PR 4 on it fails any PR that adds a raw color to a site file. Other sessions need the README
  section ("Colors and themes") to know what to do.
- **[amended]** Every page's colors will depend on `/theme.css` loading. If it fails, text
  falls back to the browser default on the default canvas (readable, unstyled). Stage 5 QA
  checks this once with the file blocked.

## Review amendments (2026-12-13)

Owner decisions are untouched. What changed and why:

| # | Was | Now | Evidence |
|---|---|---|---|
| 1 | Band classes, same token names | Band in the token name, all on `:root` | Only this allows a text-level proof; see Bands |
| 2 | Proof = identical screenshots | Text round trip + computed-style sweep; screenshots informative | Same commit, two runs: PSNR 62 to 97 dB, 1 of 4 identical |
| 3 | Move inline `:root` blocks into `theme.css` | Keep them as aliases; new tokens prefixed `--mx-` | `--line`, `--cyan`, `--violet`, `--text`, `--border` collide across families |
| 4 | Remove `color-scheme` meta in stages 1 to 4 | Keep it; add per-theme `color-scheme` in stage 5 | Removal changes scrollbars and controls on dark pages |
| 5 | CSP is `script-src 'self'` | `'self' 'unsafe-inline' ...`, production host only | `vercel.json` |
| 6 | Light inks at least 4.99:1; only cyan fails in the hero | At least 4.92:1; faint text also fails in the hero | Re-computed |
| 7 | `cssText` colors become classes; SVG attributes become classes | `var()` in `cssText`; `data-mx-*` + `:where()` | Smaller change, same cascade as today |
| 8 | `ph.css` moves to tokens | Not touched | It has no color values |
| 9 | Shared scripts tokenized with "their" stage | In the stage of the last page that loads them | `answer-counter.js` is on 12 pages, `consent.js` on all |
| 10 | (missing) | PR #108, ratchet effect on other sessions, `theme.css` as a dependency | `gh pr list`, `git worktree list` |
| 11 | Light hero veil `#F0F6FA` 0.90 to 0.93, fading to solid | The app sign-in wash (dot grid, 0.955 / 0.93 / 0.965); hero-only tokens for cyan, faint and live-chip text | Owner, 2026-12-13; contrast re-computed at 0.93 |
| 12 | Ratchet fails from stage 1 | Warns until PR 4, fails after | Owner, 2026-12-13 |

