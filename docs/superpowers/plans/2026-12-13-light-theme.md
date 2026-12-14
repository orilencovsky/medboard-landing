# Light and Dark Themes for meduxa.ai Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every page of meduxa.ai follows the visitor's device theme (saved choice, else device, else light) and offers a toggle, shipped in five PRs of which the first four change nothing a visitor can see.

**Architecture:** Every color literal in the site becomes a `var(--mx-*)` token defined once on `:root` in a generated `/theme.css`; the token name carries the band (`ink`, `paper`, `fixed`). Stages 1 to 4 are a script-driven rewrite proven by turning the tokenized text back into the original. Stage 5 adds `/theme.js`, which sets `<html data-theme>`, and two blocks in `theme.css` that re-value one token family per theme.

**Tech Stack:** Static HTML/CSS/JS, no build step. Node 22+ (`node --test`, `node:vm`, built-in `WebSocket`). Google Chrome at `/Applications/Google Chrome.app` driven over its DevTools port. `ffmpeg` for difference images. No npm dependencies.

**Spec:** `docs/superpowers/specs/2026-12-13-light-theme-design.md` (amended 2026-12-13; passages tagged **[amended]** are the ones this plan relies on).

## Global Constraints

- Marketing site only. Nothing in `app.meduxa.ai` or its repo changes.
- Two full themes. Default: `localStorage.mx_theme` (`light` or `dark`) wins; else `matchMedia('(prefers-color-scheme: dark)').matches` gives dark; else light.
- Five PRs, one per stage. Stages 1 to 4 must be visually identical to `origin/main`; `data-theme` is never set before stage 5.
- No layout, copy, type, spacing or motion changes. No new fonts, libraries, runtime dependencies or build step. No third toggle state. No new OG images.
- Hero video stays in light, under a `#F0F6FA` veil at 0.90 to 0.93.
- New tokens are named `--mx-{ink|paper|fixed}-{role}-{n}`; roles are the closed list in Task 1. Existing page variables (`--cyan`, `--line`, ...) keep their names and become aliases.
- In stages 1 to 4 a token's `:root` value is today's color exactly. No merging of near-duplicates.
- `<meta name="color-scheme" content="dark">` and `color-scheme:dark` in `academy.css` stay in every stage.
- `scripts/`, `docs/`, the two templates and `design-system/` are not deployed (`.vercelignore`). `theme.css` and `theme.js` live at the repo root. Nothing the browser needs may live under `scripts/`.
- `index.html` and `en/index.html` are changed together, always. Generated pages are changed through their template or renderer and re-rendered; never by hand.
- Live site: a merge deploys. **Commit, push and opening a PR happen only when the owner asks in the session.** Each stage ends at "ready for the owner", not at a push.
- Work only in `~/dev/medboard-landing-theme`. Do not touch the other worktrees or their branches. Temporary files go outside the repo (`$TMPDIR`); any local server binds `127.0.0.1` and is stopped by its PID.
- Rebase rule for stages 1 to 4: on a conflict in a tokenized file, take `origin/main`'s version of the file, run `theme-tokenize.mjs apply` again, then `verify`. Never hand-merge color lines.

## Review Focus

1. **A token with the right value but the wrong band** (an `ink` token on an element that sits on a light ground). Invisible in stages 1 to 4, unreadable in one theme in stage 5. Expected: every text element reaches 4.5:1 (3:1 for large text) in both themes. Pinned by the browser contrast audit in Task 9.
2. **Storage that is blocked, throws, or holds junk** (`mx_theme = "blue"`, Safari private mode). Expected: the page follows the device, the toggle still flips the current page, nothing throws. Pinned in Task 8.
3. **Another session or the date bot adds a raw color, or a `var(--mx-*)` that is not defined**, to a tokenized file. Expected: CI fails with the file and the literal. Pinned by the invariants in Task 4.
4. **`/theme.js` or `/theme.css` does not load.** Expected: without `theme.js` the page is today's design with no toggle; without `theme.css` the text is still readable on the browser's canvas. Pinned by the blocked-file sweeps in Task 11.
5. **The page comes back from the back/forward cache, another tab changes the choice, or the device switches at sunset.** Expected: the open page matches within one event, and a saved choice is never overridden by the device. Pinned in Task 8.

---

## File Structure

| File | Role | Stage |
|---|---|---|
| `scripts/theme-tokens.json` | Source of truth: palette by role, every token's base value and role, themed overrides | 1, grows to 4, themed in 5 |
| `scripts/theme-build.mjs` | Writes `/theme.css` from the JSON; `--check` | 1 |
| `theme.css` | Generated. `:root` tokens, `:where([data-mx-*])` SVG rules; stage 5: two themed blocks and `color-scheme` | 1 |
| `scripts/theme-map.json` | Per source file: which literal in which property group becomes which token | 1 to 4 |
| `scripts/theme-tokenize.mjs` | `scan`, `apply`, `verify`, `ratchet` | 1 |
| `scripts/theme-ratchet.json` | Raw color count per site file; only shrinks | 1 |
| `scripts/theme-sweep.mjs` | Chrome sweep: `capture`, `compare`, `contrast`, `shots` | 1 |
| `scripts/theme.test.mjs` | Unit tests and repo invariants | 1, extended in 5 |
| `theme.js` | Resolve, apply, toggle, listeners | 5 |

---

## Stage 1 (PR 1): tools and the two homepages

### Task 1: Token source and `theme.css` builder

**Files:**
- Create: `scripts/theme-tokens.json`, `scripts/theme-build.mjs`, `theme.css`, `scripts/theme.test.mjs`
- Modify: `.github/workflows/ci.yml` ("Generated pages are up to date" step)

**Interfaces:**
- Produces: `scripts/theme-tokens.json` shape
  `{ "palette": { "light": { "<role>": "<color>" }, "dark": { ... } }, "tokens": { "mx-ink-text-1": { "base": "#FFFFFF", "role": "text", "light"?: "<color>", "dark"?: "<color>" } } }`.
  Band is read from the name. Roles (closed): `bg`, `bg-alt`, `surface`, `border`, `border-control`, `text`, `text-muted`, `text-faint`, `accent-text`, `accent-fill`, `ai-text`, `ok-text`, `bad-text`, `soon-text`, and five that never take a palette default: `tint`, `shadow`, `veil`, `focus`, `on-accent`.
- Produces: `buildThemeCss(tokensJson: object, svgTokens: string[]) -> string` and `canonicalColor(literal: string) -> string` (uppercase 6 or 8 digit hex; `rgba(r,g,b,a)` with no spaces and a leading zero on the alpha; `white`/`black` to hex) exported from `scripts/theme-build.mjs`. CLI: `node scripts/theme-build.mjs [--check]` prints `ok       theme.css` or `written  theme.css` like the other renderers and exits 1 on `--check` drift.
- `svgTokens` = token names found in `data-mx-fill|stroke|stop="..."` across the site files; for each the builder emits `:where([data-mx-fill="T"]){fill:var(--T)}` (and `stroke`, `stop-color`).

- [ ] **Step 1: Write failing tests in `scripts/theme.test.mjs`**

```js
test('canonicalColor: one spelling per color', () => {
  assert.equal(canonicalColor('#fff'), '#FFFFFF');
  assert.equal(canonicalColor('#0e7490'), '#0E7490');
  assert.equal(canonicalColor('rgba(6, 18, 37, .92)'), 'rgba(6,18,37,0.92)');
  assert.equal(canonicalColor('white'), '#FFFFFF');
});
test('buildThemeCss: stages 1-4 output has :root only, values verbatim, names sorted', () => {
  const css = buildThemeCss({ palette: { light: {}, dark: {} }, tokens: {
    'mx-paper-surface-1': { base: '#FFFFFF', role: 'surface' }, 'mx-ink-bg-1': { base: '#061225', role: 'bg' } } }, ['mx-ink-bg-1']);
  assert.match(css, /^\/\* Generated by scripts\/theme-build\.mjs/);
  assert.ok(css.indexOf('--mx-ink-bg-1:#061225') < css.indexOf('--mx-paper-surface-1:#FFFFFF'));
  assert.ok(css.includes(':where([data-mx-fill="mx-ink-bg-1"]){fill:var(--mx-ink-bg-1)}'));
  assert.ok(!css.includes('data-theme'));
});
test('buildThemeCss rejects a bad name, an unknown role, a non-canonical base', () => {
  for (const tokens of [{ 'mx-blue-text-1': { base: '#FFFFFF', role: 'text' } }, { 'mx-ink-text-1': { base: '#FFFFFF', role: 'heading' } }, { 'mx-ink-text-1': { base: '#fff', role: 'text' } }])
    assert.throws(() => buildThemeCss({ palette: { light: {}, dark: {} }, tokens }, []));
});
test('theme.css on disk is what the builder writes', () => { /* run main with --check semantics, assert no drift */ });
```

- [ ] **Step 2: Run `node --test scripts/theme.test.mjs`.** Expected: FAIL, module not found.
- [ ] **Step 3: Implement `scripts/theme-build.mjs`** with the two exports and the CLI. Start `theme-tokens.json` with the spec's palette table under `palette` and an empty `tokens`. Write `theme.css`.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Add `node scripts/theme-build.mjs --check` to the CI drift step.**

### Task 2: Tokenizer and the text round trip

**Files:**
- Create: `scripts/theme-tokenize.mjs`, `scripts/theme-map.json`, `scripts/theme-ratchet.json`
- Test: `scripts/theme.test.mjs`

**Interfaces:**
- Consumes: `canonicalColor`, `theme-tokens.json`.
- Produces (exports):
  - `scan(text: string) -> Array<{ id, line, group, literal, snippet }>`. `literal` is canonical. `group` comes from the property the literal sits in: `text` (`color`, `-webkit-text-fill-color`, `caret-color`, `text-decoration-color`), `ground` (`background*`), `line` (`border*`, `outline*`, `column-rule*`), `shadow` (`box-shadow`, `text-shadow`, `filter`), `svg` (`fill`, `stroke`, `stop-color`, as CSS or as an attribute), `var:<name>` (the literal is the value of a custom property), `mask` (`mask*`, `-webkit-mask*`). Works on `.html`, `.css`, `.js`, `.mjs` as text, including `style="..."` attributes and string-built CSS (`cssText`, template literals). An unknown property is an error naming file and line. `id` = first 8 hex of sha1 over the 80 canonical characters before the literal plus the literal.
  - `tokenize(text, fileMap, tokens) -> string`. `fileMap` = `{ defaults: { "<group>|<literal>": "<token>" }, overrides: { "<id>": "<token>" }, keep: ["<group>|<literal>" | "<id>"] }`. CSS literal becomes `var(--token)`. An SVG attribute keeps its literal and gains `data-mx-fill|stroke|stop="token"`. `mask` is kept without listing. Throws on an unmapped occurrence and on a token whose `base` differs from the literal. Idempotent.
  - `detokenize(text, tokens) -> string`: every `var(--mx-*)` becomes its `base`; `data-mx-*` attributes and the `<link rel="stylesheet" href="/theme.css">` line are removed.
  - `sameColors(a, b) -> boolean`: both sides passed through `canonicalColor` on every literal, then compared byte for byte.
- `scripts/theme-map.json`: `{ "<source file>": fileMap | { "extends": "<source file>", "overrides"?: {...} } }`.
- CLI: `scan <file>`; `apply <file...>`; `verify --base <rev> [file...]` (default: every mapped file and every file generated from one) prints one `same     <file>` or `DIFFERS  <file>:<line>` per file and exits 1 on any difference; `ratchet [--write]` counts unmapped raw literals per site file against `scripts/theme-ratchet.json`.
- "Site files" (used here and in Task 4) = every tracked `*.html`, `*.css`, `*.js` outside `scripts/`, `docs/`, `design-system/`, `.design-sync/`, plus `scripts/render-specialties.mjs`, `scripts/render-exams.mjs`, `scripts/render-tracks.mjs`, `scripts/build-sources-page.mjs`. `scripts/make-og-image.mjs` and `make-promo-image.mjs` draw images and are excluded.

- [ ] **Step 1: Write failing tests**

```js
test('scan finds literals in a rule, an inline style, cssText and an SVG attribute', () => {
  const html = `<style>.a{color:#fff;border:1px solid rgba(34, 211, 238, .15)}.m{mask-image:linear-gradient(#000,transparent)}</style>
<p style="background: #F0F6FA">x</p><svg><path stroke="#22D3EE"/></svg><script>el.style.cssText='color:#D6EBF8;'</script>`;
  assert.deepEqual(scan(html).map((o) => o.group + '|' + o.literal),
    ['text|#FFFFFF', 'line|rgba(34,211,238,0.15)', 'mask|#000000', 'ground|#F0F6FA', 'svg|#22D3EE', 'text|#D6EBF8']);
});
test('round trip: detokenize(tokenize(x)) has the same colors as x, and tokenize is idempotent', () => { /* fixture above with a full map */ });
test('tokenize refuses an unmapped literal and a token with another value', () => { /* two assert.throws, message names the literal */ });
test('an override by id wins over the default for one occurrence only', () => { /* #fff as text twice, one overridden to mx-fixed-on-accent-1 */ });
test('SVG attribute keeps its literal and gains data-mx-stroke', () => {
  assert.ok(out.includes('stroke="#22D3EE" data-mx-stroke="mx-ink-accent-fill-1"'));
});
test('verify catches a one-character color change and a deleted declaration', () => { /* mutate tokenized text, expect sameColors false */ });
```

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement `scripts/theme-tokenize.mjs`.** `verify` reads the base text with `git show <rev>:<file>`; a file that did not exist at the base is reported as `new`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Real-prose check.** `node scripts/theme-tokenize.mjs scan index.html | wc -l` and the same for `specialty.template.html`, `academy.css`, `consent.js`, `answer-counter.js`, `404.html`, `privacy.html`. Expected: no "unknown property" error; `index.html` reports 66 distinct hex and 77 distinct rgba literals (the census at 26ab07d). Fix the scanner, not the page, for anything it cannot classify.

### Task 3: Chrome sweep

**Files:**
- Create: `scripts/theme-sweep.mjs`
- Test: `scripts/theme.test.mjs` (pure parts only; CI has no Chrome)

**Interfaces:**
- Produces CLI:
  - `capture --root <dir> --out <dir> [--pages a,b] [--theme none|light|dark] [--saved light|dark] [--no-js] [--block <path>]`. Starts its own `node:http` static server for `<dir>` on `127.0.0.1:0` (serves `/x` from `x.html`, like Vercel's `cleanUrls`) and Chrome with `--headless=new --remote-debugging-port=0 --user-data-dir=<tmp> --host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"`; stops both by PID in a `finally`. Default pages: every served `*.html`. For each page × width (375, 768, 1440) × motion (`no-preference`, `reduce`) × state it writes one text file: one line per element and per `::before`/`::after`/`::placeholder`/`::marker`/`::selection`, `domPath|` + the computed values of: `color, background-color, background-image, border-top-color, border-right-color, border-bottom-color, border-left-color, outline-color, box-shadow, text-shadow, fill, stroke, stop-color, flood-color, caret-color, text-decoration-color, column-rule-color, -webkit-text-fill-color, -webkit-text-stroke-color, accent-color, color-scheme, opacity, filter, backdrop-filter, mask-image, scrollbar-color`.
  - States: `idle`; on the homepages `answered-wrong`, `answered-right` (click a `.qopt`), `menu-open` (375 only), `faq-open`; on every page `consent` is whatever a fresh profile shows. `--theme` emulates `prefers-color-scheme`; `--saved` writes `mx_theme` before navigation.
  - `compare <outA> <outB> [--ignore "<css selector>"]` exits 0 only if every file pair is equal **and** every file has at least 500 lines (an empty capture compares equal; the prototype hit exactly that).
  - `shots --root <dir> --out <dir> [--theme ...]` full-page PNGs in reduced-motion mode at 375 and 1440; `shots-diff <outA> <outB>` writes `ffmpeg -lavfi blend=all_mode=difference` images and prints PSNR per pair.
  - `contrast` is added in Task 9.
- Exports for tests: `domPathOf`, `parseArgs`.

- [ ] **Step 1: Implement `capture` and `compare`.** Protocol calls needed: `Target.createTarget`, `Target.attachToTarget` (flat), `Page.enable`, `Emulation.setDeviceMetricsOverride`, `Emulation.setEmulatedMedia`, `Emulation.setScriptExecutionDisabled`, `Network.setBlockedURLs`, `Page.navigate`, wait for `Page.loadEventFired` plus 1.5 s, `Runtime.evaluate`.
- [ ] **Step 2: Null test.** Export the base once and sweep it twice:

```bash
BASE=$(mktemp -d); git archive origin/main | tar -x -C "$BASE"
node scripts/theme-sweep.mjs capture --root "$BASE" --out "$TMPDIR/sweep-a"
node scripts/theme-sweep.mjs capture --root "$BASE" --out "$TMPDIR/sweep-b"
node scripts/theme-sweep.mjs compare "$TMPDIR/sweep-a" "$TMPDIR/sweep-b"
```

Expected: exit 0 for all 36 served pages. A page that differs between two runs of the same tree is a harness problem (an animation or timer not settled); fix the wait or add that property to a per-page ignore with a comment, before the sweep is used as evidence. Measured so far: `index.html` and `nephrology.html` are stable in all six width/motion combinations.

- [ ] **Step 3: Sensitivity test.** In a copy of `$BASE`, change `color: #B8D4EA` to `#B8D4EB` in the `.qopt` rule of `index.html`; capture; `compare` against `sweep-a`. Expected: exit 1, about 49 differing lines at 1440.
- [ ] **Step 4: Confirm nothing is left running:** `pgrep -fl "remote-debugging-port"` prints nothing from this tool.

### Task 4: Tokenize `index.html` and `en/index.html`; invariants; docs

**Files:**
- Modify: `index.html`, `en/index.html`, `scripts/theme-map.json`, `scripts/theme-tokens.json`, `theme.css`, `scripts/theme-ratchet.json`, `scripts/theme.test.mjs`, `README.md` (new section "Colors and themes"; "What's here"; "Continuous integration")
- Check only: `scripts/render-tracks.mjs` (it writes four marked blocks into both homepages and emits no color literal today)

**Interfaces:**
- Consumes: Tasks 1 to 3.
- Produces: the first ~150 tokens; `<link rel="stylesheet" href="/theme.css">` on both homepages, placed immediately before `<link rel="stylesheet" href="/fonts/fonts.css">`.

- [ ] **Step 1: Write the failing invariants in `scripts/theme.test.mjs`**

```js
test('every var(--mx-*) and data-mx-* used in a site file is a token in theme-tokens.json', ...);
test('a file that uses a token is a stylesheet/script loaded only by pages that link /theme.css, or is such a page', ...);
test('/theme.css is linked before any other stylesheet link and before the first <style> that uses a token', ...);
test('ratchet: raw color count per site file is not above scripts/theme-ratchet.json', ...);
test('an SVG color attribute without data-mx-* is on the allowlist (logo marks) or absent', ...);
test('theme.css defines no token that no site file uses', ...);
```

- [ ] **Step 2: Run.** Expected: the ratchet test fails (no ratchet file yet); write it with `node scripts/theme-tokenize.mjs ratchet --write`, re-run, PASS with today's counts.
- [ ] **Step 3: Author the map for `index.html`.** From `scan`, give every `group|literal` a default token and add it to `theme-tokens.json` with its role. Band rule: the ground the element sits on today. Known from the inline styles: nav, mobile menu, hero and footer are ink; `#features`, `#compare`, `#ai`, `#pilot` and the page wrapper are paper. `#tracks`, `#science`, `#how`, `#faq`, `#team`, `#contact` are styled by class: read each one's background rule before assigning. Use an override where one literal plays two parts (`#fff`: text on ink, a paper surface, and text on the violet button, which is `mx-fixed-on-accent-1`). Brand gradient stops of `.btn-action` and the logo are `fixed`. `en/index.html` is `{ "extends": "index.html" }` plus overrides only where its markup differs.
- [ ] **Step 4: Apply and rebuild.** `node scripts/theme-tokenize.mjs apply index.html en/index.html && node scripts/theme-build.mjs`; add the `theme.css` link to both files.
- [ ] **Step 5: Proof 1, text round trip.** `node scripts/theme-tokenize.mjs verify --base origin/main index.html en/index.html`. Expected: `same     index.html`, `same     en/index.html`, exit 0.
- [ ] **Step 6: Proof 2, sweep.** Capture the working tree and compare with `sweep-a` from Task 3 for `index.html,en/index.html`. Expected: exit 0 in every width, motion and state.
- [ ] **Step 7: Existing gates.** `for f in scripts/*.test.mjs; do node --test "$f" || break; done`, then the three `render-*.mjs --check` commands and `theme-build.mjs --check`. Expected: all pass; `render-tracks --check` prints `ok` for both homepages (if it does not, a marked block was edited by hand: revert that block and express the change in the renderer).
- [ ] **Step 8: `ratchet --write`**, and confirm the two homepages now count only allowlisted literals.
- [ ] **Step 9: Screenshots for the owner.** `shots` on base and tree, `shots-diff`; keep the images for the PR description.
- [ ] **Step 10: README.** "Colors and themes": colors live in `scripts/theme-tokens.json`; how to add one (add the token, map it, `apply`, `theme-build`); the ratchet; the rebase rule; the three proofs and their commands.
- [ ] **Step 11: Stage gate.** Report to the owner: verify output, sweep result, test and `--check` output, screenshot diffs. Commit, push and PR only when the owner asks.

---

## Stage 2 (PR 2): specialty pages

### Task 5: `specialty.template.html`, its renderer, nine pages, `answer-counter.js`

**Files:**
- Modify: `specialty.template.html`, `scripts/render-specialties.mjs` (only if `scan` finds a literal in it), `answer-counter.js`, `scripts/theme-map.json`, `scripts/theme-tokens.json`, `theme.css`, `scripts/theme-ratchet.json`
- Regenerate: `anesthesia.html`, `cardiology.html`, `family-medicine.html`, `geriatrics.html`, `nephrology.html`, `obgyn.html`, `orthopedics.html`, `pediatrics.html`, `psychiatry.html`

**Interfaces:**
- Consumes: tools from stage 1.
- Produces: the template's `:root` block keeps its 23 color variable names as aliases, e.g. `--cyan: var(--mx-ink-accent-fill-1)`; the 198 existing `var(--cyan)`-style uses are not rewritten. The 36 rgba literals and remaining hex become tokens directly.

- [ ] **Step 1:** `scan` the template; map; note every alias used as both text and fill or ground (`--cyan`, `--violet`) in the PR notes, for the stage 5 audit.
- [ ] **Step 2:** `apply` to the template and `answer-counter.js`; add the `theme.css` link before the `fonts.css` link in the template; `node scripts/render-specialties.mjs`; `node scripts/theme-build.mjs`.
- [ ] **Step 3: Proof 1.** `verify --base origin/main` over the template, `answer-counter.js` and the nine pages. Expected: all `same`.
- [ ] **Step 4: Proof 2.** Sweep the nine pages and both homepages (they load `answer-counter.js`) against a fresh base export. Expected: exit 0.
- [ ] **Step 5:** All tests, all `--check` commands, `ratchet --write`. `scripts/answer-counter.test.mjs` must pass unchanged; if it pins a color string, that assertion moves to the token name and the PR says so.
- [ ] **Step 6: Stage gate**, as in Task 4 Step 11.

---

## Stage 3 (PR 3): exams, sources, Academy

### Task 6: `exams.template.html`, sources pages, Academy stylesheets

**Files:**
- Modify: `exams.template.html`, `scripts/build-sources-page.mjs` (its own `<style>` text: 2 hex, 1 rgba), the four hand-built pages `cardiology/sources.html`, `nephrology/sources.html`, `family-medicine/sources.html`, `geriatrics/sources.html`, `academy.css`, `academy/medical-finals.css`, `academy.html`, `academy/medical-finals.html`, `academy/study-plan.html`, `academy/wellbeing.html` (link only), `.github/workflows/ci.yml`, map, tokens, ratchet
- Regenerate: `exams.html`; `obgyn|pediatrics|psychiatry|anesthesia|orthopedics/sources.html`

**Interfaces:**
- Produces: the same alias pattern in `exams.template.html` and the hand-built sources pages (their `:root` block is identical to the specialty template's, so their maps `extends` it); in `academy.css` the seven variables on `:root` become aliases and `color-scheme:dark` stays. Academy pages link `/theme.css` before `/academy.css`.
- CI: the sources `--check` loop becomes `obgyn pediatrics psychiatry anesthesia orthopedics` (`orthopedics --check` passes today; `geriatrics` is hand-built and must stay out).

- [ ] **Step 1:** Map and `apply`; re-render `exams.html` and the five generated sources pages; `theme-build`.
- [ ] **Step 2: Proof 1** over every changed and regenerated file. Expected: all `same`.
- [ ] **Step 3: Proof 2** over `exams.html`, nine sources pages, four Academy pages. Expected: exit 0.
- [ ] **Step 4:** Tests, `--check` (with orthopedics), `ratchet --write`.
- [ ] **Step 5: Stage gate.** If PR #108 (Academy light mode) is still open, name it in the report: it edits `academy.css` and three Academy pages and sets the same `html[data-theme]`.

---

## Stage 4 (PR 4): legal, contact, connect, 404, consent banner

### Task 7: The last pages and `consent.js`

**Files:**
- Modify: `privacy.html`, `terms.html`, `accessibility.html`, `contact.html`, `connect.html`, their five `en/` twins, `404.html`, `consent.js`, map, tokens, ratchet, `scripts/theme.test.mjs`

**Interfaces:**
- Produces: `consent.js` colors as `mx-paper-*` tokens inside its `cssText` strings (the banner is a light surface on every page today). After this task every served page links `/theme.css`.

- [ ] **Step 1:** Add the invariant `test('every served page links /theme.css exactly once', ...)` and `test('ratchet file lists only allowlisted literals', ...)`. Run: FAIL.
- [ ] **Step 2:** Map and `apply` (the ten legal-family pages carry eight different `<style>` blocks with the same 21 hex and 2 rgba literals; map `privacy.html` and let the others `extends` it, with overrides only where `scan` shows a difference). Add the link. `theme-build`.
- [ ] **Step 3: Proof 1** over the twelve files. Expected: all `same`.
- [ ] **Step 4: Proof 2** over **all 36 pages** (every page loads `consent.js`), including the `consent` state. Expected: exit 0.
- [ ] **Step 5:** Tests pass, `ratchet --write` leaves only the allowlist.
- [ ] **Step 6: Stage gate.**

---

## Stage 5 (PR 5): themes on

### Task 8: `theme.js`

**Files:**
- Create: `theme.js`
- Test: `scripts/theme.test.mjs`

**Interfaces:**
- Produces: a classic script that sets `window.MeduxaTheme = { KEY, resolve, next, apply, init }`.
  - `KEY = 'mx_theme'`
  - `resolve(saved: unknown, deviceDark: boolean) -> 'light' | 'dark'`
  - `next(current: 'light'|'dark', deviceDark: boolean) -> { theme: 'light'|'dark', save: 'light'|'dark'|null }` (`save: null` means remove the key)
  - `apply(theme)`: sets `document.documentElement.dataset.theme`; sets `<meta name="theme-color">` to `#F0F6FA` (light) or `#061225` (dark), creating the tag if the page has none; updates every `[data-theme-toggle]`: removes `hidden`, sets `aria-label` to the action in the page language (`lang` starts with `he`: "מעבר למצב כהה" / "מעבר למצב בהיר"; else "Switch to dark mode" / "Switch to light mode"), shows the moon in light and the sun in dark.
  - On load, synchronously: read storage in `try`, `apply(resolve(...))`. On `DOMContentLoaded`: wire toggles. Listeners: `matchMedia` change (acts only when nothing valid is saved), `pageshow`, `storage` (key `mx_theme`).

- [ ] **Step 1: Write failing tests** (load with `node:vm`, as `answer-counter.test.mjs` does, with fake `document`, `localStorage`, `matchMedia`)

```js
test('resolve', () => {
  assert.equal(T.resolve('light', true), 'light');   assert.equal(T.resolve('dark', false), 'dark');
  assert.equal(T.resolve(null, true), 'dark');        assert.equal(T.resolve(null, false), 'light');
  for (const junk of ['blue', '', 'LIGHT', 0, {}, undefined]) assert.equal(T.resolve(junk, false), 'light');
});
test('next: choosing the device theme forgets the saved choice', () => {
  assert.deepEqual({ ...T.next('dark', false) }, { theme: 'light', save: null });
  assert.deepEqual({ ...T.next('light', false) }, { theme: 'dark', save: 'dark' });
  assert.deepEqual({ ...T.next('dark', true) }, { theme: 'light', save: 'light' });
  assert.deepEqual({ ...T.next('light', true) }, { theme: 'dark', save: null });
});
test('no matchMedia at all: light', ...);
test('storage getItem throws: follows the device, and a toggle click still flips data-theme', ...);
test('storage setItem throws: toggle flips the page and does not throw', ...);
test('device change is followed when nothing is saved and ignored when a choice is saved', ...);
test('pageshow and a storage event for mx_theme re-apply; a storage event for another key does nothing', ...);
test('page without a theme-color meta gets one; page with one gets its content replaced, not a second tag', ...);
test('toggle: hidden removed, aria-label in Hebrew on lang="he" and English otherwise, and it names the action', ...);
```

- [ ] **Step 2: Run.** FAIL. **Step 3: Implement `theme.js`.** **Step 4: Run.** PASS.

### Task 9: Themed values, contrast, light hero

**Owner, 2026-12-13: the light hero copies the app's sign-in screen** (`src/Auth.jsx`, `.mbauth-bg::after`; same video clip). Light `.hero-overlay`, replacing the 0.90 to 0.93 veil: `radial-gradient(color-mix(in srgb,#0e7490 14%,transparent) 1px,transparent 1.4px) 0 0/22px 22px, linear-gradient(165deg,rgba(240,246,250,.955) 0%,rgba(240,246,250,.93) 60%,rgba(240,246,250,.965) 100%)`. Dark hero stays as it is today. Keep the existing two-copy crossfade and the reduced-motion rule.

**Added by the PR 1 review:** before theming, `theme-build.mjs` must fail when an ink token in a non-palette role (`on-accent`, `focus`, `tint`, `shadow`, `veil`) has no `light` value, or a paper token in one has no `dark` value. Two known cases: the compose button arrow (`mx-paper-on-accent-1` on `mx-paper-text-3`) and the cyan focus ring (`mx-ink-focus-1`) on a light ground.

**Files:**
- Modify: `scripts/theme-tokens.json`, `scripts/theme-build.mjs`, `theme.css`, `scripts/theme-sweep.mjs` (`contrast`), `scripts/theme.test.mjs`
- Modify (hero only): `index.html`, `en/index.html` if a hero element needs a different token (small cyan text to a hero-specific token; faint text to a muted one)

**Interfaces:**
- Produces: `buildThemeCss` also emits `html[data-theme="light"]{color-scheme:light;<every mx-ink token>}` and `html[data-theme="dark"]{color-scheme:dark;<every mx-paper token>}`. Value of a token in its themed block: its explicit `light`/`dark` if present; else `palette[theme][role]`, carrying the base's alpha when the base is `rgba`. Roles `tint`, `shadow`, `veil`, `focus` have no default: the build throws and names the token if the explicit value is missing. `fixed` tokens appear in neither block.
- Produces: `theme-sweep.mjs contrast --root <dir> --theme light|dark [--pages ...]`: for every element with its own text, computed `color` against the ground composited from its ancestors' `background-color`s; prints `page | width | domPath | fg | bg | ratio` for ratios under 4.5 (under 3.0 when `font-size` is at least 24px, or 18.66px and bold), and separately lists elements over a gradient, image or video as `manual`. Exit 1 if any ratio line is printed.

- [ ] **Step 1: Failing tests**

```js
test('themed blocks: ink tokens only in light, paper tokens only in dark, fixed in neither', ...);
test('default value is the palette role, with the token alpha kept', () => { /* base rgba(34,211,238,0.15), role accent-fill, light -> rgba(14,116,144,0.15) */ });
test('a tint/shadow/veil/focus token without an explicit themed value fails the build, naming the token', ...);
test('contrast of the palette: every text role on bg, bg-alt and surface is >= 4.5 in both themes; border-control >= 3', ...);
test('hero in light: text, muted and the hero cyan #155E75 are >= 4.5 over the veil at 0.90 on black', ...);
```

- [ ] **Step 2:** Run, FAIL; implement; PASS.
- [ ] **Step 3: Fill the explicit values.** Hero veil stops: `rgba(240,246,250,0.90)` to `0.93`; nav ground `rgba(240,246,250,0.92)`; light shadows navy-tinted (`rgba(15,23,42,…)`) and faint; focus rings per the spec. For Academy, start from the light values in PR #108's `academy.css`.
- [ ] **Step 4: Browser contrast audit, both themes, all pages** (with `theme.js` loaded by the page, after Task 10; this step is run again there). Expected: exit 0. Each finding is one of: wrong band in the map (fix the map, `apply`, and `verify --base origin/main` must still say `same`), or a role value that needs an explicit override. Look at every `manual` line in a screenshot.

### Task 10: Head wiring and toggle on every page

**Files:**
- Modify: `index.html`, `en/index.html`, `specialty.template.html`, `exams.template.html`, `scripts/build-sources-page.mjs`, the four hand-built sources pages, the ten legal-family pages, `404.html`, the four Academy pages, `scripts/theme.test.mjs`, `README.md`, `design-system/src/styles.css`
- Regenerate: nine specialty pages, `exams.html`, five sources pages

**Interfaces:**
- Consumes: `MeduxaTheme`, `[data-theme-toggle]`.
- Produces: `<script src="/theme.js"></script>` (no `defer`, no `async`) directly after `<meta charset ...>` on every page. Toggle markup, identical everywhere except the label language: `<button type="button" data-theme-toggle hidden aria-label="…">` holding the sun and moon icons, 44×44, in the header next to the language link, with the same frame as the menu button. `404.html` gets the script and no button.

- [ ] **Step 1: Failing tests**

```js
test('every served page loads /theme.js synchronously in <head>, after <meta charset> and before /theme.css', ...);
test('<meta charset> is still within the first 1024 bytes of every page', ...);
test('every page except 404.html has exactly one [data-theme-toggle], with the hidden attribute and type="button"', ...);
test('no page sets data-theme in its markup', ...);
```

- [ ] **Step 2:** Run, FAIL; edit templates, renderers and hand pages; re-render; run, PASS; all `--check` commands pass.
- [ ] **Step 3: Fit at 360.** `shots` at 360 for `index.html`, `en/index.html`, `nephrology.html`, `privacy.html`, both themes. The nav row must not wrap or overflow (`document.documentElement.scrollWidth === 360`). If it does, the button moves to the top row of the mobile menu under 420px, as the spec says.
- [ ] **Step 4:** README: toggle, key, default rule, no-JS state, rollback (revert this PR). `design-system/src/styles.css`: add the token names and both themes' values.

### Task 11: Full QA and preview

**Files:** none new; fixes land in the files of Tasks 8 to 10.

- [ ] **Step 1: No JavaScript is today's design.** `capture --no-js` on the base export and on the tree; `compare --ignore "[data-theme-toggle]"`. Expected: exit 0 on all pages.
- [ ] **Step 2: `theme.js` blocked is today's design.** `capture --block "*/theme.js"` on the tree against the base idle capture, same ignore. Expected: exit 0.
- [ ] **Step 3: `theme.css` blocked stays readable.** `shots --block "*/theme.css"` for `index.html` and `nephrology.html`; look at them. Expected: text readable on the canvas. If not, give `body` ground and text a literal fallback (`var(--token, #literal)`) and re-run Proof 1.
- [ ] **Step 4: No flash.** For device light and dark × saved none, light, dark: `capture` with a script installed by `Page.addScriptToEvaluateOnNewDocument` that records `document.documentElement.dataset.theme` in the first `requestAnimationFrame`. Expected: it already equals `resolve(saved, deviceDark)` in all six cases, on `index.html`, `nephrology.html`, `privacy.html`, `academy.html`.
- [ ] **Step 5: Contrast audit** (Task 9 Step 4), both themes, all pages, all scripted states. Expected: exit 0, every `manual` line looked at.
- [ ] **Step 6: Matrix by eye.** Both themes at 360, 768, 1440, Hebrew and English: hero question answered wrong and right, tutor box and chips, mobile menu, FAQ open, consent banner, the four homepage inputs and any other form control (native controls change with `color-scheme`), focus ring on a link and on `.btn-action` in an ink and a paper section, forced colors, reduced motion, print preview, the live counter line. Hero in light: if the video reads as lifeless, report it to the owner with the screenshot; "no video in light" is the spec's one-rule fallback and is the owner's call.
- [ ] **Step 7:** All tests, all `--check` commands.
- [ ] **Step 8: Stage gate.** Report to the owner with screenshots of both themes. After the owner asks for the push: open the Vercel preview, repeat Step 6 on a phone-sized viewport there, and say plainly that the preview does not send the production CSP. After the owner merges: load `https://meduxa.ai` in both themes and read the console for CSP reports.

---

## Self-Review

1. **Spec coverage.** Behaviour table: Task 8. Tokens and bands: Tasks 1, 2, 4 to 7. Palette, contrast, hero: Task 9. Toggle, legal header, 404: Task 10. `answer-counter.js`: Task 5. Focus rings (already variables, scoped by section id; they become aliases): Task 4. SVG attributes: Task 2 (`data-mx-*`). Hand-built sources, `medical-finals.css`, CI orthopedics: Task 6. Consent banner: Task 7. `design-system/src/styles.css`: Task 10. Rollout proofs: Tasks 2, 3 and each stage gate. Testing section: `theme.test.mjs` (Tasks 1, 2, 4, 7, 8, 9, 10), browser QA (Task 11). Not built, by the spec's own non-goals: syncing with the app, a third state, OG images.
2. **Step scan.** Map authoring (Task 4 Step 3) is the one step that is judgment rather than transcription; its errors are caught by Proof 1 (wrong value) and the contrast audit (wrong band).
3. **Names.** `canonicalColor`, `buildThemeCss` (Task 1); `scan`, `tokenize`, `detokenize`, `sameColors` (Task 2); `capture`, `compare`, `shots`, `shots-diff`, `contrast` (Tasks 3, 9); `MeduxaTheme.{KEY,resolve,next,apply,init}` (Task 8); `data-theme-toggle`, `data-mx-fill|stroke|stop`, `mx_theme` used with the same spelling throughout.
4. **Review Focus.** Lines 1 to 5 are pinned in Tasks 9, 8, 4, 11 and 8.
5. **Open for the owner** (none blocks stage 1): what to do with PR #108; merge order against PRs #124 and #125 and the uncommitted work in two other worktrees; whether the ratchet may fail other sessions' PRs from stage 1 on, or only warn until stage 4.
