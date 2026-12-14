# Light and Dark Themes for meduxa.ai Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every page of meduxa.ai follows the visitor's device theme (saved choice, else device, else light) and offers a toggle, shipped in five PRs of which the first four change nothing a visitor can see.

**Architecture:** Every color literal in the site becomes a `var(--mx-*)` token defined once on `:root` in a generated `/theme.css`; the token name carries the band (`ink`, `paper`, `fixed`). Stages 1 to 4 are a script-driven rewrite proven by turning the tokenized text back into the original. Stage 5 adds `/theme.js`, which sets `<html data-theme>`, and two blocks in `theme.css` that re-value one token family per theme.

**Tech Stack:** Static HTML/CSS/JS, no build step. Node 22+ (`node --test`, `node:vm`, built-in `WebSocket`). Google Chrome at `/Applications/Google Chrome.app` driven over its DevTools port. `ffmpeg` for difference images. No npm dependencies.

**Spec:** `docs/superpowers/specs/2026-12-13-light-theme-design.md` (amended 2026-12-13; passages tagged **[amended]** are the ones this plan relies on).

## Global Constraints

- Marketing site only. Nothing in `app.meduxa.ai` or its repo changes.
- Two full themes. Default: `localStorage.mx_theme` (`light` or `dark`) wins; else `matchMedia('(prefers-color-scheme: dark)').matches` gives dark; else light.
- Five PRs, one per stage. Stages 1 to 4 must be visually identical to `$BASE` (see below); `data-theme` is never set before stage 5.
- No layout, copy, type, spacing or motion changes. No new fonts, libraries, runtime dependencies or build step. No third toggle state. No new OG images.
- Hero video stays in light, under the app's sign-in wash (owner, 2026-12-13; exact value in Task 9): a cyan dot grid over `rgba(240,246,250,…)` stops at 0.955 / 0.93 / 0.965. This replaces the earlier "0.90 to 0.93 veil" everywhere.
- New tokens are named `--mx-{ink|paper|fixed}-{role}-{n}`; roles are the closed list in Task 1. Existing page variables (`--cyan`, `--line`, ...) keep their names and become aliases.
- In stages 1 to 4 a token's `:root` value is today's color exactly. No merging of near-duplicates.
- `<meta name="color-scheme" content="dark">` and `color-scheme:dark` in `academy.css` stay in every stage.
- `scripts/`, `docs/`, the two templates and `design-system/` are not deployed (`.vercelignore`). `theme.css` and `theme.js` live at the repo root. Nothing the browser needs may live under `scripts/`.
- `index.html` and `en/index.html` are changed together, always. Generated pages are changed through their template or renderer and re-rendered; never by hand.
- Live site: a merge deploys. **Commit, push and opening a PR happen only when the owner asks in the session.** Each stage ends at "ready for the owner", not at a push.
- Work only in `~/dev/medboard-landing-theme`. Do not touch the other worktrees or their branches. Temporary files go outside the repo (`$TMPDIR`); any local server binds `127.0.0.1` and is stopped by its PID.
- Rebase rule for stages 1 to 4: on a conflict in a tokenized file, take `origin/main`'s version of the file, run `theme-tokenize.mjs apply` again, then `verify`. Never hand-merge color lines. `apply` then prints `unmapped colors` for literals the other side added (add map defaults and tokens) and `STALE <file>: override|keep <id>` for ids whose 80-character context moved (re-author those overrides from `scan`); both must be cleared before `verify`.
- **All stages accumulate, uncommitted, in this one worktree** (owner rule: commit only on request). Therefore:
  - `BASE` is the commit the worktree's files came from, not whatever `origin/main` is today: `BASE=$(cat .superpowers/sdd/2026-12-13-light-theme/pr1/base.txt)` (26ab07d). Every `verify` runs `--base "$BASE"`; every sweep baseline is an export of `$BASE`. `git fetch` at the start of each stage; if `origin/main` is no longer `$BASE`, report it and run the rebase procedure below before building, never silently.
  - `verify --base "$BASE"` with **no file list** checks every file mapped so far plus the pages generated from them. Use it at every stage gate; it is the cumulative Proof 1.
  - Each stage gate writes `.superpowers/sdd/2026-12-13-light-theme/prN/`: `base.txt` (`$BASE`), `files.txt` (every path that differs from `$BASE`, untracked included, `.superpowers/` excluded: `git status --porcelain -uall | cut -c4- | grep -v '^\.superpowers/'`), and `prN-tree.tgz` (`tar -czf … -T files.txt`). Snapshots are **cumulative** (`pr2` holds stage 1 too), because `theme-tokens.json`, `theme-map.json`, `theme.css`, `theme-ratchet.json`, `theme.test.mjs`, `README.md` and `ci.yml` grow in every stage.
  - When the owner asks to commit, the PRs are **stacked**: branch `feat/light-theme-1` at `$BASE`, extract `pr1`, commit; branch `feat/light-theme-2` from it, extract `pr2`, commit; and so on. Each commit's diff is exactly one stage. PR N targets PR N-1's branch (or `main` once N-1 merged; after a squash merge use `git rebase --onto origin/main feat/light-theme-<N-1> feat/light-theme-<N>`). `docs/superpowers/*` rides along at its latest version; no proof depends on it.
  - A later stage that has to fix a file owned by an earlier stage makes the fix in the tree; it lands in the later PR and the stage report lists it. Earlier snapshots are not rewritten.
- **PRs #124 (pricing section: `pricing.css`, `pricing.js`, template, nine pages, `build-sources-page.mjs`) and #125 (OB/GYN live: template, both renderers, nine pages, five generated sources pages, `exams.html`, both homepages through `tracks.json`) stay unmerged** (owner, 2026-12-13). While they are open, nothing changes and `$BASE` stays 26ab07d. If either merges before this stack: new `$BASE` = `origin/main`; for every file of ours it touched, take `origin/main`'s version and re-`apply` (rebase rule above); re-render generated pages; `theme-build`; `verify --base "$NEW_BASE"` all `same`; capture a new full sweep baseline from `$NEW_BASE`; rewrite every `prN` snapshot in order. New shared files from #124 (`pricing.css`, `pricing.js`) are tokenized in the stage of the last page that loads them (stage 2 if only the nine specialty pages do; stage 3 if `build-sources-page.mjs` keeps them in the sources pages' head). If they merge after this stack instead, their branches take `main`'s tokenized files and re-`apply` the map; until PR 4 their new raw colors only warn, after PR 4 they fail CI.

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
BASE_DIR=$(mktemp -d); git archive origin/main | tar -x -C "$BASE_DIR"
node scripts/theme-sweep.mjs capture --root "$BASE_DIR" --out "$TMPDIR/sweep-a"
node scripts/theme-sweep.mjs capture --root "$BASE_DIR" --out "$TMPDIR/sweep-b"
node scripts/theme-sweep.mjs compare "$TMPDIR/sweep-a" "$TMPDIR/sweep-b"
```

Expected: exit 0 for all 36 served pages. A page that differs between two runs of the same tree is a harness problem (an animation or timer not settled); fix the wait or add that property to a per-page ignore with a comment, before the sweep is used as evidence. Measured so far: `index.html` and `nephrology.html` are stable in all six width/motion combinations.

- [ ] **Step 3: Sensitivity test.** In a copy of `$BASE_DIR`, change `color: #B8D4EA` to `#B8D4EB` in the `.qopt` rule of `index.html`; capture; `compare` against `sweep-a`. Expected: exit 1, about 49 differing lines at 1440.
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

## What stage 1 taught (binding for Tasks 5 to 11)

Stage 1 is built and reviewed, uncommitted (snapshot `pr1/`). The tools differ from the text of Tasks 1 to 4 in ways later tasks depend on:

- **Commands as they really are.** Baselines live in `$TMPDIR/meduxa-theme/`: `base` (export of `$BASE`), `sweep-a` (full capture, 256 files, 36 pages), `nojs-a` (`--no-js`, 228 files). macOS may clear `$TMPDIR`; if `sweep-a/manifest.json` is missing, rebuild: `git archive "$BASE" | tar -x -C "$TMPDIR/meduxa-theme/base"`, then `capture --root "$TMPDIR/meduxa-theme/base" --out "$TMPDIR/meduxa-theme/sweep-a"` (about 7 minutes; `nojs-a` the same with `--no-js`).
- **`compare` needs `--subset` for a partial page set.** Without it, captures with different page sets fail. Use `--pages …` plus `compare --subset` only for quick iteration. **Proof 2 at every stage gate is a full capture of the tree compared with `sweep-a` without `--subset`** (all 36 pages, so pages from earlier stages and pages that load a shared file are re-proven too).
- `compare` also fails when the two captures were taken with different `--theme/--saved/--no-js/--block` (`none` and `light` count as one), on pages under their line floor (500, or the named lower floors for six small pages), and on a directory compared with itself. Captures never serve the hero video and do not capture `<head>`.
- `apply` reports `STALE` override ids and exits 1; `ratchet --write` refuses to raise a count without `--allow-raise` (never use that flag in this plan: a raised count is a mapping miss).
- Override ids collide in repeated markup (11 shared ids on `index.html`): an override by id hits every copy. Where copies need different tokens, use a different default per `group|literal` or split the markup's context; check with `scan` that the count of overridden occurrences is what you meant.
- `verify` cannot see whether a page that loads a tokenized shared `.js`/`.css` links `theme.css`; the Task 4 invariant test does. Run the full test file, not only `verify`.
- **The ratchet test warns, it does not fail, until PR 4** (owner, 2026-12-13): `the site scans clean; raw colors above theme-ratchet.json only warn until PR 4` in `theme.test.mjs`. A file the scanner cannot read still fails. Task 7 turns it back into a hard failure.
- The token count is far above the first estimate (221 after stage 1: 156 ink, 38 paper, 27 fixed). Do not merge tokens to keep it down.
- `fixed` tokens carry palette roles (`accent-fill`, `on-accent`, `shadow`); they get **no** themed value (Task 9).
- `shots` tiles pages taller than 4000px and needs `ffmpeg`. Screenshots are informative only.

---

## Stage 2 (PR 2): specialty pages

### Task 5: `specialty.template.html`, its renderer, nine pages, `answer-counter.js`

**Files:**
- Modify: `specialty.template.html`, `scripts/render-specialties.mjs` (only if `scan` finds a literal in it), `answer-counter.js`, `scripts/theme-map.json`, `scripts/theme-tokens.json`, `theme.css`, `scripts/theme-ratchet.json`
- Regenerate: `anesthesia.html`, `cardiology.html`, `family-medicine.html`, `geriatrics.html`, `nephrology.html`, `obgyn.html`, `orthopedics.html`, `pediatrics.html`, `psychiatry.html`, **and the five generated sources pages** `obgyn|pediatrics|psychiatry|anesthesia|orthopedics/sources.html`: `build-sources-page.mjs` copies the track page's whole `<head>` (its `<style>` and the new `theme.css` link included), so after the nine pages change, CI's `build-sources-page.mjs <id> --check` fails unless they are re-rendered in this stage. They carry the template's tokens from now on; the script's own `<style>` literals (2 hex, 1 rgba) stay raw until Task 6 (same color either way, so nothing visible changes).

**Interfaces:**
- Consumes: tools from stage 1.
- Produces: the template's `:root` block keeps its 23 color variable names as aliases, e.g. `--cyan: var(--mx-ink-accent-fill-1)`; the 198 existing `var(--cyan)`-style uses are not rewritten. The 36 rgba literals and remaining hex become tokens directly.
- `answer-counter.js` sits in the hero on both homepages (over the light wash in stage 5): its tokens are its own (do not reuse homepage tokens) and carry `"note": "live counter, hero"`, so Task 9 gives them hero values.

- [ ] **Step 1:** `scan` the template; map; note every alias used as both text and fill or ground (`--cyan`, `--violet`) in the PR notes, for the stage 5 audit. Specialty pages are ink top to bottom: where a block must alternate grounds in light, give it its own ground token now (Spec, Bands).
- [ ] **Step 2:** `apply` to the template and `answer-counter.js` (clear every `STALE` and `unmapped` line); add the `theme.css` link before the `fonts.css` link in the template; `node scripts/render-specialties.mjs`; `for id in obgyn pediatrics psychiatry anesthesia orthopedics; do node scripts/build-sources-page.mjs "$id"; done`; `node scripts/theme-build.mjs`.
- [ ] **Step 3: Proof 1.** `node scripts/theme-tokenize.mjs verify --base "$BASE"` (no file list: homepages, template, `answer-counter.js`, nine pages and five sources pages). Expected: every line `same`, exit 0.
- [ ] **Step 4: Proof 2.** Full capture of the tree to `$TMPDIR/meduxa-theme/tree2`; `compare "$TMPDIR/meduxa-theme/sweep-a" "$TMPDIR/meduxa-theme/tree2"` without `--subset`. Expected: `same 256 files of 36 pages`, exit 0.
- [ ] **Step 5:** All tests (the ratchet test may print `WARNING RAW` lines for files not yet tokenized; none may name a file mapped in stages 1 or 2), all `--check` commands including the four sources `--check` runs, `ratchet --write` (no `--allow-raise`). `scripts/answer-counter.test.mjs` must pass unchanged; if it pins a color string, that assertion moves to the token name and the PR says so.
- [ ] **Step 6: Stage gate**, as in Task 4 Step 11, plus the `pr2/` snapshot (Global Constraints).

---

## Stage 3 (PR 3): exams, sources, Academy

### Task 6: `exams.template.html`, sources pages, Academy stylesheets

**Files:**
- Modify: `exams.template.html`, `scripts/build-sources-page.mjs` (its own `<style>` text: 2 hex, 1 rgba), the four hand-built pages `cardiology/sources.html`, `nephrology/sources.html`, `family-medicine/sources.html`, `geriatrics/sources.html`, `academy.css`, `academy/medical-finals.css`, `academy.html`, `academy/medical-finals.html`, `academy/study-plan.html`, `academy/wellbeing.html` (link only), `.github/workflows/ci.yml`, map, tokens, ratchet
- Regenerate: `exams.html`; `obgyn|pediatrics|psychiatry|anesthesia|orthopedics/sources.html`

**Interfaces:**
- Produces: the same alias pattern in `exams.template.html` and the hand-built sources pages (their `:root` block is identical to the specialty template's, so their maps `extends` it); in `academy.css` the seven variables on `:root` become aliases and `color-scheme:dark` stays. Academy pages link `/theme.css` before `/academy.css`.
- CI: the sources `--check` loop becomes `obgyn pediatrics psychiatry anesthesia orthopedics` (`orthopedics --check` passes today; `geriatrics` is hand-built and must stay out).

- [ ] **Step 1:** Map and `apply` (clear `STALE`/`unmapped`); re-render `exams.html` and the five generated sources pages (they already carry the template's tokens from stage 2; this pass tokenizes `build-sources-page.mjs`'s own `<style>`); `theme-build`.
- [ ] **Step 2: Proof 1.** `verify --base "$BASE"` with no file list. Expected: every line `same` (stages 1 and 2 included). The four hand-built sources pages and the Academy files must be in `theme-map.json`, or `verify` does not see them.
- [ ] **Step 3: Proof 2.** Full capture, `compare` with `sweep-a` without `--subset`. Expected: exit 0, 36 pages.
- [ ] **Step 4:** Tests, `--check` (with orthopedics), `ratchet --write`.
- [ ] **Step 5: Stage gate** plus `pr3/`. If PR #108 (Academy light mode) is still open, name it in the report: it edits `academy.css` and three Academy pages and sets the same `html[data-theme]`.

---

## Stage 4 (PR 4): legal, contact, connect, 404, consent banner

### Task 7: The last pages and `consent.js`

**Files:**
- Modify: `privacy.html`, `terms.html`, `accessibility.html`, `contact.html`, `connect.html`, their five `en/` twins, `404.html`, `consent.js`, map, tokens, ratchet, `scripts/theme.test.mjs`

**Interfaces:**
- Produces: `consent.js` colors as `mx-paper-*` tokens inside its `cssText` strings (the banner is a light surface on every page today). After this task every served page links `/theme.css`.

- Modify also: `README.md` (the ratchet now fails CI; say so in "Colors and themes").

- [ ] **Step 1:** Add the invariant `test('every served page links /theme.css exactly once', ...)` and `test('ratchet file lists only allowlisted literals', ...)`, and **turn the warn-only ratchet test back into a hard failure** (rename it `the site scans clean and no file is above theme-ratchet.json`; body `assert.equal(result.status, 0, result.stdout + result.stderr)`; delete the owner-decision comment and the `WARNING` diagnostics). Run: FAIL.
- [ ] **Step 2:** Map and `apply` (the ten legal-family pages carry eight different `<style>` blocks with the same 21 hex and 2 rgba literals; map `privacy.html` and let the others `extends` it, with overrides only where `scan` shows a difference). Add the link. `theme-build`.
- [ ] **Step 3: Proof 1.** `verify --base "$BASE"` with no file list. Expected: every line `same`.
- [ ] **Step 4: Proof 2.** Full capture (every page loads `consent.js`, and the `consent` state is in every capture), `compare` with `sweep-a` without `--subset`. Expected: exit 0, 36 pages.
- [ ] **Step 5:** Tests pass (the ratchet test now fails on any count above the file), `ratchet --write` leaves only the allowlist.
- [ ] **Step 6: Stage gate** plus `pr4/`. Stage 4 is the last stage that `verify` and the full sweep prove byte-for-byte; record `pr4/` carefully, it is also the "no theme" reference for stage 5.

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

**From Task 7:** give explicit dark values to `mx-paper-on-accent-2`, `mx-paper-shadow-3`, `-4`, and keep the warm legal warning card warm in dark. The consent banner must stay readable if `theme.css` fails to load (Task 11 Step 3 screenshots it).

**From Task 6:** exams and sources pages share the specialty tokens, so the hero-text light values apply to them too; `mx-ink-veil-11` (Academy top bar) needs an explicit light value. Academy calendar chips are `fixed`.

**From Task 5:** (a) specialty pages take section grounds from `var(--ink)` / `var(--deep)`, so in light `.features` and its cards would both be white: give them separate light values or a border. (b) The specialty hero gets the homepage light wash, so its text needs hero-scoped light values too, not only the homepages'. (c) `mx-ink-on-accent-1`, `mx-ink-tint-61` and `-62` need explicit light values.

**Owner, 2026-12-13: the light hero copies the app's sign-in screen** (`src/Auth.jsx`, `.mbauth-bg::after`; same video clip). It replaces the earlier "0.90 to 0.93 veil" in every place. Dark hero stays as it is today. Keep the existing two-copy crossfade and the reduced-motion rule.

The app's value is `radial-gradient(color-mix(in srgb,#0e7490 14%,transparent) 1px,transparent 1.4px) 0 0/22px 22px, linear-gradient(165deg,rgba(240,246,250,.955) 0%,rgba(240,246,250,.93) 60%,rgba(240,246,250,.965) 100%)`. Here it is written with tokens, because the scanner rejects `color-mix()` and raw literals are ratcheted: `color-mix(in srgb,#0e7490 14%,transparent)` is exactly `rgba(14,116,144,0.14)`. Rule, added to both homepages' `<style>` directly after the `.hero-overlay` rule:

```css
html[data-theme="light"] .hero-overlay { background: radial-gradient(var(--mx-ink-tint-D) 1px, transparent 1.4px) 0 0/22px 22px, linear-gradient(165deg, var(--mx-ink-veil-1) 0%, var(--mx-ink-veil-2) 60%, var(--mx-ink-veil-3) 100%); }
```

`mx-ink-tint-D` = the next free `mx-ink-tint-<n>`, `{ "base": "rgba(14,116,144,0.14)", "role": "tint", "light": "rgba(14,116,144,0.14)", "note": "light hero dot grid; used only under html[data-theme=light]" }`. `mx-ink-veil-1/2/3` get `light` `rgba(240,246,250,0.955)`, `rgba(240,246,250,0.93)`, `rgba(240,246,250,0.965)`. The rule needs a selector the dark state never matches, so it is the one structural CSS addition of stage 5 (besides Task 10's markup); it does not touch the no-theme state.

**What the wash costs, measured** (WCAG, worst case = black video frame, lowest stop 0.93): `--text` 14.0, `--text-muted` 5.95, `--ai-text` 6.1, `--border-control` 3.7 pass; `--text-faint` 4.27, `--accent-text` 4.21 and `--ok-text` `#0F766E` 4.30 **fail**. The video contributes 3.5 to 7% of each pixel: in light it is a faint texture, as in the app. The dot grid is 1px dots every 22px; it is texture, not a ground, and is left out of contrast numbers.

**Hero elements outside the question card** (`<header data-mq-hero>` minus `.qcard`; on both homepages, plus the live counter line from `answer-counter.js`) sit on the wash, not on a solid ground. Each gets a token of its own where it shares one today, by map override (same base, so `verify` stays `same`), and these light values:

| Element | Token today | Light value |
|---|---|---|
| Stage label `.hero-stage`, small cyan text | `mx-ink-accent-text-4` (own) | `#155E75` (5.71) |
| Headline gradient text (large) | `mx-ink-accent-text-9` / `-10` (own) | `#0369A1` / `#0E7490` (large text, ≥ 3) |
| `.hero-tracks-label`, `.hero-track-soon`, faint text under the CTA | `mx-ink-text-faint-4` (own; the CTA note uses shared `mx-ink-text-faint-1` today: override it to `-faint-4`) | `#475569` (muted, 5.95) |
| `.hero-track--live` text | shared `mx-ink-ok-text-4`: new own token, same base `#5EEAD4` | `#115E59` (5.96 on the wash, 4.93 with a 0.15 teal tint) |
| Live counter line (`answer-counter.js`) | its own tokens (Task 5) | text `#0F172A` / `#475569`, accent `#155E75` |
| Subtitle, chip text, `.hero-track` border | `text-muted-1`, `border-control-1` (shared) | palette default (pass) |

The question card, its chips (`.qreply`) and tutor box are ink tokens on the card's own ground `mx-ink-surface-5`; in light they take the palette (white card, `#E2E8F0` hairline, light text roles, all ≥ 4.92 on white). Its shadow `mx-ink-shadow-3` (`0 30px 80px`) gets the shadow rule below, which keeps the card distinct from a 93 to 96% white wash. Nothing in the card keeps a dark value; check that in the Task 11 shots.

**Non-palette roles need explicit themed values** (added by the PR 1 review; builder must enforce). Value order for a token in its themed block: its explicit `light`/`dark`; else the role rule below; else, for a palette role, `palette[theme][role]` with the token's alpha; else the build fails naming the token. `fixed` tokens: neither block, no value needed, whatever their role.

| Band → theme | Role | Rule |
|---|---|---|
| ink → light | `tint` | by hue, alpha kept: `34,211,238` and `56,189,248` → `14,116,144`; `124,92,255` → `74,56,201`; `94,234,212` → `15,118,110`; `248,113,113` → `185,28,28`; `125,162,196` → `71,85,105`. Any other hue: explicit value required |
| ink → light | `shadow` | `rgba(15,23,42, a/4)`, rounded to 2 decimals, at least 0.04 |
| ink → light | `veil` | `rgba(240,246,250, a)` (hero veils 1 to 3 are explicit, above) |
| ink → light | `focus` | explicit: `mx-ink-focus-1` `#0E7490`, `mx-ink-focus-2` `#4A38C9` |
| paper → dark | `tint` | hue `34,211,238` kept as is; others explicit (`mx-paper-tint-6` `#E6F4F8`, the outline-button hover: `rgba(34,211,238,0.1)`) |
| paper → dark | `focus` | explicit: `mx-paper-focus-1` `#A78BFA`, `mx-paper-focus-2` `#22D3EE` |
| paper → dark | `on-accent` | explicit: `mx-paper-on-accent-1` (arrow on the compose button, whose circle `mx-paper-text-3` turns light) `#061225` |
| paper → dark | `shadow` | explicit (2 tokens): `rgba(0,0,0,a)` with the token's alpha, judged in the shots |

The hue rules live in `theme-tokens.json` under `"rules"` (read by the builder; a hue not listed fails), so a later tint needs no code change. Tokens added in Tasks 5 to 7 follow the same table.

**Files:**
- Modify: `scripts/theme-tokens.json`, `scripts/theme-build.mjs`, `theme.css`, `scripts/theme-sweep.mjs` (`contrast`, `--force-theme`), `scripts/theme-map.json`, `scripts/theme.test.mjs`
- Modify (hero only): `index.html`, `en/index.html` (the light hero rule above; the hero overrides are map changes plus `apply`)

**Interfaces:**
- Produces: `buildThemeCss` also emits `html[data-theme="light"]{color-scheme:light;<every mx-ink token>}` and `html[data-theme="dark"]{color-scheme:dark;<every mx-paper token>}`, values by the order above.
- Produces: `theme-sweep.mjs capture|shots|contrast --force-theme light|dark`: sets `document.documentElement.dataset.theme` from `Page.addScriptToEvaluateOnNewDocument`, so the themed CSS can be audited **before** `theme.js` is wired (Task 10). Recorded in the manifest; `compare` treats it like `--theme`.
- Produces: `theme-sweep.mjs contrast --root <dir> (--theme light|dark | --force-theme light|dark) [--pages ...]`: for every element with its own text, computed `color` against the ground composited from its ancestors' `background-color`s; prints `page | width | domPath | fg | bg | ratio` for ratios under 4.5 (under 3.0 when `font-size` is at least 24px, or 18.66px and bold), and separately lists elements over a gradient, image or video as `manual`. Exit 1 if any ratio line is printed. The hero is always `manual` (the header has a gradient and the capture serves no video).

- [ ] **Step 1: Failing tests**

```js
test('themed blocks: ink tokens only in light, paper tokens only in dark, fixed in neither (a fixed accent-fill token gets no value)', ...);
test('default value is the palette role, with the token alpha kept', () => { /* base rgba(34,211,238,0.15), role accent-fill, light -> rgba(14,116,144,0.15) */ });
test('role rules: an ink tint maps by hue with its alpha, an ink shadow becomes rgba(15,23,42,a/4), an ink veil becomes rgba(240,246,250,a)', ...);
test('a tint with an unlisted hue, a focus or an on-accent token without an explicit themed value fails the build, naming the token', ...);
test('contrast of the palette: every text role on bg, bg-alt and surface is >= 4.5 in both themes; border-control >= 3', ...);
test('hero in light, over rgba(240,246,250,0.93) on black: #0F172A, #475569, #155E75, #115E59, #4A38C9 >= 4.5; #0E7490 and #0369A1 >= 3; #64748B >= 3', ...);
```

- [ ] **Step 2:** Run, FAIL; implement; PASS.
- [ ] **Step 3: Fill the values.** Hero: the table and the light hero rule above (both homepages). Nav ground: the veil rule gives `mx-ink-veil-8/9` `rgba(240,246,250,0.92)` / `0.98`. For Academy, start from the light values in PR #108's `academy.css` (explicit `light` on the Academy tokens). `theme-build`.
- [ ] **Step 4: Contrast audit before wiring, both themes, all pages:** `contrast --force-theme light` and `--force-theme dark`. Expected: exit 0 after fixes. Each finding is one of: wrong band in the map, or a value that needs an explicit override. **Band and token fixes happen here, before Task 10**, because they are proven with the stage-4 tools: change the map, restore the file from the stage-4 snapshot (`tar -xzf .superpowers/sdd/2026-12-13-light-theme/pr4/pr4-tree.tgz <file>`; homepages: then re-add the light hero rule) and `apply`, then `verify --base "$BASE"`: every file except the two homepages `same`; the homepages differ only at the light hero rule's line (check with `git diff --no-index` against `pr4/`). Look at every `manual` line in a `shots --force-theme` image.
- [ ] **Step 5: No-theme state still unchanged.** Full capture (no `--force-theme`), `compare` with `sweep-a` without `--subset`: exit 0. This is the last byte-for-byte proof; after Task 10 adds markup, `verify` reports `DIFFERS` on every page by design, and Task 11 Steps 1 and 2 carry the proof.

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

From here `verify --base "$BASE"` reports `DIFFERS` on every page by design (Task 10 markup). "Today's design" is proven by Steps 1 and 2 against the `$BASE` baselines.

- [ ] **Step 0: Two sweep changes, test first** (`scripts/theme.test.mjs`, pure parts):
  - `compare --accept-block`: the only way to compare a `--block` capture with an unblocked one. It lets exactly the `block` option differ and prints `block differs (accepted)`; any other option difference still fails. Test: without the flag exit 1; with it exit 0; with it and a `--theme` difference exit 1.
  - `--ignore "[data-theme-toggle]"` must drop the button **and its descendants** (the sun and moon SVGs) and renumber later siblings. Test with a fixture page that has the button with two SVG children, before trusting Steps 1 and 2.
  - `first-frame --root <dir> --pages a,b [--theme light|dark] [--saved light|dark|none]`: installs a script with `Page.addScriptToEvaluateOnNewDocument` that stores `document.documentElement.dataset.theme` in the first `requestAnimationFrame`; prints `page | device | saved | expected | got` and exits 1 on any mismatch (`expected` from `MeduxaTheme.resolve` loaded with `node:vm`).
- [ ] **Step 1: No JavaScript is today's design.** `capture --no-js` of the tree (all pages); `compare "$TMPDIR/meduxa-theme/nojs-a" <tree> --ignore "[data-theme-toggle]"` without `--subset`. Expected: exit 0, 36 pages.
- [ ] **Step 2: `theme.js` blocked is today's design.** `capture --block "*/theme.js"` of the tree (all pages); `compare "$TMPDIR/meduxa-theme/sweep-a" <tree> --ignore "[data-theme-toggle]" --accept-block`. Expected: exit 0, 36 pages. (A base capture with the same `--block` is impossible: a block that matches nothing fails by design.)
- [ ] **Step 3: `theme.css` blocked stays readable.** `shots --block "*/theme.css"` for `index.html` and `nephrology.html`; look at them. Expected: text readable on the canvas. If not, give `body` ground and text a literal fallback (`var(--token, #literal)`), then re-run Steps 1 and 2.
- [ ] **Step 4: No flash.** `first-frame` for device light and dark × saved none, light, dark on `index.html`, `nephrology.html`, `privacy.html`, `academy.html`. Expected: exit 0, all 24 lines match.
- [ ] **Step 5: Contrast audit with the real `theme.js`:** `contrast --theme light` and `--theme dark` (device emulation, nothing saved), all pages, all scripted states. Expected: exit 0, every `manual` line looked at. A band fix now is made by hand at the occurrence (swap for a token with the same base) **and** in `theme-map.json` (so a later re-`apply` gives the same text), then Steps 1 and 2 again.
- [ ] **Step 6: Matrix by eye.** Both themes at 360, 768, 1440, Hebrew and English: hero question answered wrong and right, tutor box and chips, mobile menu, FAQ open, consent banner, the four homepage inputs and any other form control (native controls change with `color-scheme`), focus ring on a link and on `.btn-action` in an ink and a paper section, forced colors, reduced motion, print preview, the live counter line. Hero in light needs the real video, which no capture or `shots` serves: look at it on a `127.0.0.1` static server of the tree (stopped by PID) or on the preview, both themes, a frame with dark footage and one with bright footage. The video is 3.5 to 7% of each pixel under the wash, as in the app (owner's choice); show the owner the light hero screenshot either way. "No video in light" stays the spec's one-rule fallback and the owner's call. Also check: the question card is a white card with a visible edge and shadow on the wash, its chips and tutor box have no dark remnant, and the dot grid does not crawl when the video crossfades.
- [ ] **Step 7:** All tests, all `--check` commands.
- [ ] **Step 8: Stage gate.** Report to the owner with screenshots of both themes. After the owner asks for the push: open the Vercel preview, repeat Step 6 on a phone-sized viewport there, and say plainly that the preview does not send the production CSP. After the owner merges: load `https://meduxa.ai` in both themes and read the console for CSP reports.

---

## Self-Review

1. **Spec coverage.** Behaviour table: Task 8. Tokens and bands: Tasks 1, 2, 4 to 7. Palette, contrast, hero: Task 9. Toggle, legal header, 404: Task 10. `answer-counter.js`: Task 5. Focus rings (already variables, scoped by section id; they become aliases): Task 4. SVG attributes: Task 2 (`data-mx-*`). Hand-built sources, `medical-finals.css`, CI orthopedics: Task 6. Consent banner: Task 7. `design-system/src/styles.css`: Task 10. Rollout proofs: Tasks 2, 3 and each stage gate. Testing section: `theme.test.mjs` (Tasks 1, 2, 4, 7, 8, 9, 10), browser QA (Task 11). Not built, by the spec's own non-goals: syncing with the app, a third state, OG images.
2. **Step scan.** Map authoring (Task 4 Step 3) is the one step that is judgment rather than transcription; its errors are caught by Proof 1 (wrong value) and the contrast audit (wrong band).
3. **Names.** `canonicalColor`, `buildThemeCss` (Task 1); `scan`, `tokenize`, `detokenize`, `sameColors` (Task 2); `capture`, `compare`, `shots`, `shots-diff`, `contrast` (Tasks 3, 9); `MeduxaTheme.{KEY,resolve,next,apply,init}` (Task 8); `data-theme-toggle`, `data-mx-fill|stroke|stop`, `mx_theme` used with the same spelling throughout.
4. **Review Focus.** Lines 1 to 5 are pinned in Tasks 9, 8, 4, 11 and 8.
6. **Amended 2026-12-13 after stage 1** (Opus review): Global Constraints (`$BASE`, cumulative snapshots, stacked PRs, PRs #124/#125), "What stage 1 taught", Tasks 5 to 7 proofs (no-file-list `verify`, full sweep without `--subset`, the five generated sources pages in stage 2, ratchet hardening in Task 7), Task 9 rewritten (app wash, hero token table, role rules, `--force-theme`, band fixes before wiring), Task 11 Steps 0 to 5 (`--accept-block`, ignore descendants, `first-frame`).
5. **Open for the owner:** what to do with PR #108 (before Task 6 Step 5 and Task 9 Step 3, which reuse its Academy light values). Decided 2026-12-13: the ratchet only warns until PR 4 (Task 7 hardens it); PRs #124 and #125 stay unmerged for now (Global Constraints say what happens when either merges); the light hero copies the app's sign-in wash (Task 9). Uncommitted work in two other worktrees still conflicts with stages 1 to 4 and is resolved by the rebase rule.
