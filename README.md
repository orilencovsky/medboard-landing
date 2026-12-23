# MeduXa.ai — marketing site

The public landing site for **[MeduXa.ai](https://meduxa.ai)** — a source-grounded, AI-powered
platform for medical board exam prep. This repo is the marketing site only; the product itself
lives in a separate private repo and is served from `app.meduxa.ai`.

| | |
|---|---|
| **Live (HE)** | https://meduxa.ai |
| **Live (EN)** | https://meduxa.ai/en |
| **Host** | Vercel (static, `cleanUrls: true`; `/he` 308s to `/?lang=he`) |
| **Product** | Board-exam prep for Israeli residents: seven open courses, a free plan and two paid plans (`/prices`) |

> The repo is still named `medboard-landing` after the product's former name, **MedBoard IL**.
> The product rebranded to **MeduXa** in July 2026; the repo name is historical.

## What's here

```
index.html               Hebrew / RTL landing page — the root (single file: markup + inline CSS + inline JS)
en/index.html            English landing page — a full translation, not a wrapper
privacy.html, terms.html, accessibility.html          Legal pages, Hebrew (/privacy, /terms, /accessibility)
en/privacy.html, en/terms.html, en/accessibility.html Legal pages, English (under /en)
404.html                 Not-found page — one bilingual file for every missing path
theme.js                 Picks light or dark before the first paint and runs the theme button; see "Colors and themes"
theme.css                GENERATED color tokens (`--mx-*`), linked by every page that uses one; never edit by hand.
                         See "Colors and themes"
scripts/theme-tokens.json    the source of theme.css: one entry per color token (value and role)
scripts/theme-map.json       which color literal in which file becomes which token
scripts/theme-ratchet.json   raw color literals a site file may still hold: none; the tests fail on any
scripts/theme-build.mjs      writes theme.css (`--check` = drift guard)
scripts/theme-tokenize.mjs   scan / apply / verify / ratchet
scripts/theme-sweep.mjs      computed colors and screenshots from headless Chrome (tests of all of these: theme.test.mjs)
fonts/                   Self-hosted IBM Plex: `fonts.css` (the @font-face rules every page links), the woff2
                         subsets, `OFL.txt` (the font license) and `README.md` (source, version, how to regenerate);
                         see "Fonts"
hero.mp4 / hero.webm             Desktop hero video
hero-mobile.mp4 / hero-mobile.webm   Phone hero video (<=600px)
og-image.png             Open Graph / Twitter card — English (/en)
og-image-he.png          Open Graph / Twitter card — Hebrew (root)
specialty.template.html  The ONE template behind the eight specialty pages below (header + exam countdown, sample
                         questions, sources, status, method, features, comparison, closing). Hand-authored input to
                         `scripts/render-specialties.mjs`, which renders it with the page data; not deployed
specialties/             Per-specialty page data (`nephrology|family-medicine|pediatrics|cardiology|geriatrics|psychiatry|anesthesia|obgyn.json`): copy,
                         sample questions, sign-up settings. Exam dates and sources are NOT here — see "Exam dates"
nephrology.html          /nephrology — the live nephrology sub-specialty (part A) page, with an app CTA
                         (`התחילו ללמוד — חינם`, `pl=hero|closing`); linked from the homepage's #tracks card
cardiology.html          /cardiology — the live cardiology sub-specialty page, with an app CTA
                         (`התחילו ללמוד — חינם`, `pl=cardio_hero|cardio_closing`); linked from the homepage's
                         #tracks card. No launch-price copy anywhere
family-medicine.html     /family-medicine — the live family medicine Stage A page (open since 2026-11-30), with an app CTA
                         (`התחילו ללמוד — חינם`, `pl=fm_hero|fm_closing`); linked from the homepage's #tracks card.
                         No launch-price copy; its old waitlist form (source 'landing_fm') is gone
pediatrics.html          /pediatrics — the live pediatrics Stage A page, with an app CTA; linked from the homepage's #tracks card
geriatrics.html, psychiatry.html, obgyn.html
                         /geriatrics, /psychiatry, /obgyn — live Stage A pages since the public launch, with an app CTA
                         (`pl=hero|nav|closing&bundle=<id>`). No launch-price copy; their waitlist forms are gone
anesthesia.html          /anesthesia — "coming soon" page for Stage A, with a consented email sign-up
                         (source 'landing_anes', interest 'anesthesia'). No launch-price copy
                         (all eight specialty pages are generated: `node scripts/render-specialties.mjs`; see "Specialty pages")
og-nephrology.png, og-cardiology.png, og-family-medicine.png, og-pediatrics.png,
og-geriatrics.png, og-psychiatry.png, og-anesthesia.png, og-obgyn.png
                         link-preview cards (what WhatsApp shows for each page's link)
whatsapp-nephrology.png, whatsapp-cardiology.png, whatsapp-family-medicine.png, whatsapp-pediatrics.png
                         1080x1080 versions of the same ad, to send as an image
tracks.json              The study tracks (live / coming soon) behind the homepage's #tracks cards, hero chips,
                         top banner and closing line, in both languages; see "Study tracks" below
robots.txt, sitemap.xml  Indexing — this site is the only indexed MeduXa surface
vercel.json              Vercel config (cleanUrls + the language routing rules)
prices.html              /prices — plans and prices per specialty; generated, see "Prices page"
prices.json, prices.template.html  its data and its page shell (neither is deployed)
.vercelignore            Keeps the build inputs out of the deployment: `specialty.template.html`, `exams.template.html`,
                         `prices.template.html`, `prices.json`, `specialties/`, `docs/`, `scripts/`, `design-system/`, `.design-sync/` and `.github/`. So the
                         raw templates (full of `{{…}}` placeholders), the page data, the internal docs (specs, plans,
                         unapproved question candidates), the build/check scripts, the design-system sources and the CI
                         config are not served. `api/` and everything else still deploy (no page loads anything from
                         `scripts/`: the shared countdown is inlined into each page by the renderers)
.github/workflows/ci.yml On every pull request and on main after a merge: the unit tests, the renderers' `--check`
                         modes and `scripts/check-crawler-exemption.mjs` (see "Continuous integration")
.github/workflows/ima-dates.yml  the daily exam-date check against the IMA calendar (see "Exam dates")
api/tutor.js             Serverless endpoint behind the hero card's live AI tutor
scripts/prep-hero-video.sh   ffmpeg pipeline that produces the four hero video files
scripts/make-og-image.mjs    renders an OG card to PNG (`node scripts/make-og-image.mjs he`)
scripts/make-promo-image.mjs renders a specialty promo card: `og|square` × `fm|peds|nephro|cardio` (`fm` is the default;
                         `nephro` and `cardio` are "open now" with no launch-price line),
                         e.g. `node scripts/make-promo-image.mjs og cardio` -> og-cardiology.png. The raw render is large, so shrink
                         it afterwards: `pngquant --quality 80-95 --ext .png -f <file>` if installed (optional), else
                         Pillow `quantize(256)` (~100-145 KB either way; the Mac these were made on has no pngquant).
                         The script loads IBM Plex from the repo's own `fonts/fonts.css`, so it needs no network. Chrome binary: `$CHROME`
                         if set, else the first of a Playwright headless shell, `/Applications/Google Chrome.app/…`,
                         `google-chrome`, `chromium` that answers `--version` — so on a Mac the local Chrome is used as is.
                         After re-rendering, bump the `?v=` on og:image/twitter:image so WhatsApp refetches
scripts/check-crawler-exemption.mjs  guards the language router in vercel.json: the crawler exemption, plus a
                         simulation of every `/` redirect against a table of router cases (`--table` prints it;
                         `--config <file>` checks another copy). Run by CI
scripts/render-tracks.mjs    renders tracks.json into both landing pages (`--check` = drift guard; tests beside it)
scripts/render-specialties.mjs  renders specialty.template.html + specialties/*.json + tracks.json into the eight
                         specialty pages (`--check` = drift guard; tests beside it)
scripts/build-sources-page.mjs  builds /<track>/sources from the track's rendered page, tracks.json and
                         its own copy (`node scripts/build-sources-page.mjs <obgyn|pediatrics|psychiatry|anesthesia>`, `--check` = drift guard); see "Sources pages"
scripts/render-prices.mjs  renders prices.template.html + prices.json + tracks.json into prices.html (`--check` = drift
                         guard; tests beside it)
scripts/countdown.mjs    the Israel-date day count to an exam, shared by the renderer and the page's script (tests beside it)
docs/hero-video-prompt.md    The generation prompt behind the hero footage
```

There is **no build step and no dependencies** — the pages are hand-authored static HTML with
inline styles and inline scripts, and `api/tutor.js` is a single `fetch` against OpenRouter's
chat completions API, so there is no root `package.json` for Vercel to install from either. Open
`index.html` in a browser, or serve the directory:

```bash
python3 -m http.server 8000
```

Then visit http://localhost:8000/ (HE) and http://localhost:8000/en/ (EN).

Language routing happens at the Vercel edge, so locally `/` always renders Hebrew and `/en` always
renders English — see **Language routing** below for how to exercise the real rules.

## Page structure

Both language versions share the same section order, anchored for in-page nav:

| Anchor | Section (EN heading) |
|---|---|
| — | Hero — video background + the one-line pitch, and one chip per study track |
| `#tracks` | "Choose your specialty" — one card per study track, rendered from `tracks.json` |
| `#science` | "Learning backed by how the brain actually works" — the nine evidence-based principles |
| `#features` | "Everything you need to pass — nothing you don't" |
| `#how` | "From first question to exam day" |
| `#compare` | "Not a question bank. Not a general AI tool." — a table against two generic categories (static banks, general AI tools), deliberately naming no specific product |
| `#pilot` | "Ready to study smarter?" — the nephrology call to action, plus a line pointing coming-soon tracks back to `#tracks` |

`#tracks` replaced the old `#vision` section ("One engine, every board exam") on 2026-10-07.

## Study tracks

`tracks.json` is the one list of study tracks. Each entry has an `id`, a `status` (`live` or
`soon`), an `href`, and per-language copy (`he`, `en`). From it, `node scripts/render-tracks.mjs`
writes four places in **both** landing pages, between marker comments:

| Marker | What | Notes |
|---|---|---|
| `tracks:cards` | the `#tracks` grid | a `live` card spans two of four columns; `soon` cards one |
| `tracks:chips` | the hero chips under the main CTA | Hebrew: link to the specialty page (`href`). `/en`: in-page jumps to `#track-<id>` (no English specialty pages) |
| `tracks:announce` | the top banner | optional. Currently removed from both pages (2026-11-17); to bring it back, re-add the marker pair + the `.announce` CSS to index.html. Hebrew only; lists the `soon` tracks with `"launchOffer": true`; omitted when there is none |
| `tracks:closing` | the line under the `#pilot` CTA | lists every `soon` track |

**Adding a specialty is one entry** in `tracks.json`, then `node scripts/render-tracks.mjs`, then
commit the list and both pages together. Never hand-edit between the markers — the next render
overwrites it, and `node scripts/render-tracks.mjs --check` (run it beside the crawler check)
exits 1 when a page has drifted from the list. Tests: `node --test scripts/render-tracks.test.mjs`.
The pages stay plain static HTML, so crawlers, no-JS visitors and the first paint all see the cards.

- `cta` on an entry adds `data-cta` to its card, which makes the click count as `cta_click` (see
  Analytics). No entry sets it today: the nephrology card goes to `/nephrology`, not to the app, so it
  fires only `track_click`.
- `exam` and `sources` on an entry feed the specialty pages, and `launchOffer` puts a `soon` track in the
  top banner (see "Exam dates" and "Specialty pages").
- `pageLang` marks a destination page in another language: on `/en`, every card whose page is Hebrew
  (all eight today) shows a "Hebrew content" pill, which is also part of the link's accessible
  description, and the link carries `hreflang="he"`.
- `{{…}}` inside a Hebrew blurb marks a Latin run (`1,000+`, `AI`) that is rendered as
  `<span class="ltr-iso">`.
- When a coming-soon track goes live: flip its `status`, point `href` at the app with a `pl` value
  the app already accepts, and re-render — its card widens, and it drops out of the banner and the
  closing line by itself.

## Specialty pages

`/nephrology`, `/cardiology`, `/family-medicine`, `/pediatrics`, `/geriatrics`, `/psychiatry`,
`/anesthesia` and `/obgyn` are generated from one template,
`specialty.template.html`, with one data file per page in `specialties/<track-id>.json` (copy, status
lines, sample questions, sign-up settings). `node scripts/render-specialties.mjs` writes each page to
`<track href>.html` at the repo root; the generated pages are committed, so there is still no build
step at deploy. `node scripts/render-specialties.mjs --check` exits 1 when a page has drifted (run it
beside the other checks); never hand-edit a generated page. Tests:
`node --test scripts/render-specialties.test.mjs scripts/countdown.test.mjs`.

Page order: header + exam countdown, sample questions (absent when there are none), sources, status,
method, features, comparison, closing. A `mode: "live"` page ends in an app button and the free plan's limits, with a link to `/prices#<track>`. `"syllabusChecked": true`
adds the line that all its questions were checked against the current syllabus: set it only when the owner confirmed it for that course; a
`mode: "soon"` page ends in the consented sign-up form. Exam name, date and sources come from the
track's entry in `tracks.json`, never from the page data (see "Exam dates").

The template, the page data and `docs/` are not meant to be served: `.vercelignore` keeps
`specialty.template.html`, `exams.template.html`, `prices.template.html`, `prices.json`, `specialties/` and
`docs/` out of the deployment, along with `scripts/`, `design-system/`, `.design-sync/` and `.github/`. `api/` still deploys.

| Track id | Analytics prefix | Waitlist source / interest | App module |
|---|---|---|---|
| `nephrology` | `nephro` | — (live: app button) | `nephrology` |
| `family-medicine` | `fm` | — (live: app button) | `family` |
| `pediatrics` | `peds` | — (live: app button) | `peds` |
| `cardiology` | `cardio` | — (live: app button) | `cardio` |
| `geriatrics` | `geri` | — (live: app button) | `geriatrics` |
| `psychiatry` | `psych` | — (live: app button) | `psychiatry` |
| `anesthesia` | `anes` | `landing_anes` / `anesthesia` | `anesthesia` |
| `obgyn` | `obgyn` | — (live: app button) | `obgyn` |

## Exam dates

The dates on the specialty pages and their countdowns live in one place: the `exam` object of each
entry in `tracks.json` (`date`, `nameHe`, `url`). No page or script hard-codes a date. The count is
by Israel's calendar day (not UTC), shows `הבחינה היום` on the day itself, and once the date has
passed shows `מועד הבחינה הבא יפורסם בקרוב` instead of a negative or stale number. The exam name and
date are also in the served HTML, so crawlers and no-JS visitors see them.

`date` may be left out while the IMA has not published a sitting yet: the page then shows
`<exam name> · מועד הבחינה טרם פורסם` and no countdown. Add the date as soon as the calendar lists
it. Last checked 2026-11-16: every track has a date.

Reading the calendar: each row is date, registration window, specialty, then `מסלול` / `אירוע` and
the event type. The type comes after the specialty, so a parser that takes the line before the date
reads the previous row's type. The same row can appear twice (anesthesia Stage A, 22.06.2027).

**Daily check.** `.github/workflows/ima-dates.yml` runs `scripts/check-ima-dates.mjs` every morning
(and on demand from the Actions tab). For each track it looks up the calendar rows named by
`exam.ima` (`specialty`, `event` and an optional `route`, spelled as the IMA spells them; rows with a
route, such as רפואה דחופה / למומחים ברפואת ילדים, match only a track that names it). When `exam.date` is not a listed
upcoming sitting, it takes the next listed one: it writes `tracks.json`, swaps the date on the
track's hand-built sources page, re-renders the pages, runs the tests and opens (or updates) a PR from
`bot/ima-dates`. Nothing goes live until that PR is merged. It opens one issue, titled "Exam-date
check against the IMA calendar needs attention", when:
- the calendar cannot be read or has under 100 rows (exit 2, nothing written);
- a listed date vanished with no other sitting;
- a specialty has no rows at all;
- a specialty has rows but none for the track's event (renamed?);
- an earlier sitting is listed before the track's date;
- a changed track's `nameHe` carries its own date (cardiology's part B), which needs a hand edit;
- the bot branch has commits that are not the bot's (they are never pushed over);
- the workflow itself failed.

A PR that needs a person says so in its title. Edit on main, not on the bot branch. When main
already matches the calendar, the next run closes the open bot PR and deletes its branch.
Closing a bot PR without merging does not stop it: while the calendar and `tracks.json` disagree,
the next run opens it again.

The issue is edited, not commented on, so it notifies once, and it closes itself on the next clean
run. The workflow can open PRs only if Settings → Actions → General → "Allow GitHub Actions to
create and approve pull requests" is on. Until then the issue links the branch instead.
Locally: `node scripts/check-ima-dates.mjs --dry-run`.

The tests check that the pages match `tracks.json`, not which dates it holds, so a bot PR passes
them (simulated with nephrology, cardiology and obgyn moving at once).

By hand:

1. Open the IMA calendar (`https://www.ima.org.il/Internship/Events.aspx`) and filter by specialty.
2. Take only the exam rows — never `ועדה מקצועית` (a professional committee, not an exam) — and only
   part A / Stage A.
3. Update `exam.date` for each track in `tracks.json`.
4. Re-check each date a month before it, when the IMA finalises it.
5. Run `node scripts/render-specialties.mjs` and `node scripts/render-exams.mjs`, and commit `tracks.json` with the regenerated pages. The
   footnote on the pages says the date may change (`לפי לוח הבחינות של הר״י · המועד עשוי להשתנות`),
   so a late move is a data fix, not a redesign.

Off that spine sit six standalone legal pages — `/privacy`, `/terms`, `/accessibility` and their
`/en` counterparts — reachable from every footer.

## Legal pages

`privacy.html` / `terms.html` and `en/privacy.html` / `en/terms.html` are four independent files in
the same hand-authored style as the landing pages, sharing a small `.doc` stylesheet rather than a
template. They exist because the site collects email addresses from EU visitors by design: the edge
router sends every non-Israeli, non-Hebrew-speaking request to `/en`, which puts the site squarely
inside the GDPR alongside Israel's Privacy Protection Law (Amendment 13).

What has to stay true as the site changes — each of these is a statement the pages make:

| The pages say | So if you change… |
|---|---|
| Waitlist emails are kept 24 months, or until deletion is requested (30-day turnaround) | …see [Handling a deletion request](#handling-a-deletion-request) — today that's a manual `DELETE` against Supabase, not an automated flow, so the 30-day and 24-month promises hold only as long as someone is actually doing that by hand |
| Without consent only `mx_lang` (cookie) and `mx_analytics_consent` (localStorage) are stored; GA4 and Clarity cookies are set **only after opt-in** | …any new identifier-based script must load through `consent.js` and be named in § 3 and § 4 of both pages |
| Processors are Supabase, Vercel, OpenRouter and Anthropic, plus Google (GA4) and Microsoft (Clarity) only with consent, transferring under their DPAs' SCCs | …a new third-party script or backend is a new named processor in § 4 |
| `privacy@meduxa.ai` is answered within 30 days | …the address has to keep reaching a human; it is the only contact point in both documents |
| The controller is "MeduXa" | …on incorporation, name the registered entity here — a trade name alone does not satisfy GDPR Art. 13(1)(a) |

Both documents carry a "last updated" line that should move whenever their substance does. Neither
has been reviewed by a lawyer.

## Accessibility

`/accessibility` and `/en/accessibility` are the accessibility statement, in the same hand-authored
style as the other legal pages. They exist because the site serves the Israeli public, where the
Equal Rights for Persons with Disabilities Regulations (Service Accessibility Adjustments),
5773-2013 expect a business website to meet **IS 5568 level AA** (which adopts WCAG 2.0) and to
publish a statement saying so. Like the privacy and terms pages, it has not been reviewed by a
lawyer, and no certified accessibility professional (מורשה נגישות) has audited the site — the
statement says both of those in its own text rather than implying otherwise.

**The statement is a set of claims about the code, so the code has to keep making them true:**

| The statement says | So keep true |
|---|---|
| Every interactive element is reachable by `Tab` and fires on `Enter`/`Space` | The demo card's options, chips, send and expand controls are `div`s with `role="button"`; their keyboard handling is wired by hand in the page script. A new `div` control needs the same wiring — see the `keydown` delegation at the bottom of `index.html` |
| Every page has a skip link, first in the tab order, pointing at `<main id="main">` | Every page except `404.html` carries `<a class="skip" href="#main">` right after `<body>` and exactly one `<main id="main">`. A new page needs both |
| Every text colour meets 4.5:1 against its background | Check any new colour before using it. Two were fixed to make this true: the waitlist status line (`#94A3B8` → `#64748B`, 2.56:1 → 4.76:1) and the legal pages' "last updated" line (`#64748B` → `#5B6B80`, 4.37:1 → 4.99:1 on `#F0F6FA`) |
| The hero video is silent, decorative and hidden under `prefers-reduced-motion` | It is `muted`, `aria-hidden="true"`, and hidden by the reduced-motion media query. Any new motion follows the same rule |
| Section 4 lists the known gaps | It names four, honestly — unmarked `lang` on Latin terms inside Hebrew (WCAG 3.1.2), the hover-and-click science cards, unreviewed live tutor wording, and third-party DOI links. **Fixing one means deleting it from the list; adding a gap means adding it** |
| Reports go to `privacy@meduxa.ai`, answered within 30 days | Same inbox as the privacy pages. If a dedicated `accessibility@` alias is ever created, it changes in both language versions together |

The statement also carries the date it was last checked (currently **2 September 2026**) and states
that the check was a self-assessment by the development team. That date should move only when
someone actually re-checks. Note it deliberately does **not** name an accessibility coordinator or a
phone number: the regulations require appointing one at 25+ employees, so revisit this on hiring.

## The 404 page

`404.html` at the repo root is served by Vercel for **every** missing path, including paths under
`/en`, so it is one bilingual file rather than two — the page picks its own language on load, most
explicit signal first:

1. the path (`/en/...` was clearly aimed at the English side),
2. the `mx_lang` cookie (a preference the visitor already stated),
3. `navigator.language`.

The edge router's country check cannot be reproduced there. The `redirects` in `vercel.json` only
match `/`, so a 404 never passes through them and `x-vercel-ip-country` never reaches the page. An
Israeli visitor on an English-language browser therefore lands on the English 404 while the router
would have kept them on Hebrew — the single point where the two disagree, and it is not fixable
client-side.

`python3 -m http.server` returns its own plain 404 and never reaches this file, so exercise it on a
preview deployment or with a static server that falls back to `404.html`.

## Language routing

`/` is the Hebrew page and `/en` is the English one; the choice between them is made by the
**Vercel edge router**, in the `redirects` block of `vercel.json`. Hebrew is the default — a request
for `/` is sent on to `/en` only when one of these holds:

| # | Condition | Why |
|---|---|---|
| 1 | Cookie `mx_lang=en` | The visitor has chosen English before |
| 2 | `Accept-Language` lists **no** `he` or `iw` tag (in any position), **and** `x-vercel-ip-country` is **not** `IL`, **and** the `User-Agent` is not a crawler | Neither a Hebrew-language browser nor an Israeli visitor — and a person rather than a bot |

Rule 2 is skipped once the `mx_lang` cookie exists, so a stated preference always beats a guessed
one. Note it is a single rule with all the conditions at once: an Israeli visitor on an
English-language browser stays on Hebrew, which is the same call the previous English-root version
made in reverse.

### Crawlers are exempt from rule 2, and the Hebrew page could not be indexed without it

The redirects are **307 (temporary)** and both pages carry `hreflang` tags, and that was once
assumed to leave each language independently indexable. **It did not.** Googlebot crawls from US
addresses and sends no `Accept-Language` header at all, and it carries no cookie and no query
string — so every one of rule 2's `missing` conditions held for it and `https://meduxa.ai/`
answered it with a 307 to `/en`. Search Console filed the Hebrew homepage under **"Page with
redirect"**, which means never indexed; and because `hreflang="he"` pointed at a URL that
redirected, the pair could not be read as one cluster either. A 307 tells Google the move is
temporary, but it does not make the redirecting URL indexable in its own right.

The fix is the last `missing` condition on rule 2: a `User-Agent` that looks like a crawler. A
bot's UA matches the pattern, so that condition is not "missing", so the rule does not fire and `/`
serves the Hebrew page with a 200.

This is **not cloaking**. Googlebot receives at `/` exactly the bytes an Israeli visitor receives,
`/en` stays separately crawlable with its own self-referential canonical, and nothing is served to
a bot that a reader cannot reach. The pattern covers search crawlers and also social unfurlers
(`facebookexternalhit`, `WhatsApp`, Slack, Telegram, LinkedIn) — without it, a Hebrew link shared
into an Israeli WhatsApp thread was unfurled by following the redirect, so the preview showed the
**English** title and `og-image.png` instead of the Hebrew ones.

`node scripts/check-crawler-exemption.mjs` is the guard: 26 real crawler and fetcher user-agents
must reach `/` un-redirected, 7 real browser user-agents must stay routed, and 19 router cases
(Accept-Language with and without Hebrew, near misses such as `hebrew` or `she-IL`, no header at
all, Israel, the cookie, `?lang=he`, a crawler) must land where expected, with every `has`/`missing`
value matched against the whole string as Vercel does. It also fails on any redirect whose `source`
is not `/` or `/he`, since the simulation would not see it. Run it after any edit to the
`redirects` block; CI runs it on every pull request.

PageSpeed Insights / Lighthouse are **not** exempt: their user-agents carry no tool-specific token,
so from abroad they are routed like any English browser. To audit the Hebrew page, give them
`https://meduxa.ai/?lang=he`, which is never redirected. It exists because this bug is **invisible from Israel** — the owner's own
browser satisfies rule 2 and sees a 200 — so nothing short of a request from abroad, or this
check, would notice the condition being dropped again.

The `mx_lang` cookie (one year, `SameSite=Lax`, `Secure`) is written client-side by the pages
themselves, since only the router reads it, and it records only an **explicit** choice — merely
landing on a page writes nothing, so a Hebrew speaker who follows a shared `/en` link is not pinned
to English for a year:

- `/` writes `mx_lang=en` when the EN switch is clicked, and `mx_lang=he` when it is reached with
  `?lang=he` (the `עברית` switch on `/en` and the 404 page, and the old `/he` address). It then
  strips the `lang` param back out of the URL (leaving any `utm_*` intact) so a copied link doesn't
  carry the lock to the next person.
- `/en` writes `mx_lang=he` when its `עברית` switch is clicked.

Every rule also requires the `lang` query param to be **absent** — that is what keeps `/?lang=he`
from being bounced straight to `/en` before the cookie can be written. The `עברית` switcher on `/en`
links to `/?lang=he` for exactly that reason.

`/he` — the address the Hebrew page used to live at — **308s to `/?lang=he`**, not to `/`. The param
matters: without it, an old Hebrew link followed by someone carrying an `mx_lang=en` cookie would be
bounced straight to `/en`, and the explicit link would lose to the stale cookie.

Visitors from before the cookie existed carry `mbil_lang` in localStorage. `/en` migrates a stored
`he` over to the cookie once and sends them back to the root; a stored `en` needs no migration,
since the router would send them to `/en` anyway.

> **Country detection only exists on Vercel.** Served locally over `python3 -m http.server` there is
> no router, so `/` always renders Hebrew — test rule 2 on a preview deployment. `vercel dev` does
> not evaluate the geolocation `has` condition either.

### Adding a third language

Everything above is built for exactly two locales — the redirect rules are one binary choice
(`mx_lang=en` present or not), not a per-language table. Arabic, Russian, and French are on the
roadmap; when one is actually being added, plan for more than a new folder:

- **Routing** — `vercel.json`'s `redirects` need a real per-language rule set instead of the current
  he/en binary (cookie value, `Accept-Language` match, and a fallback per locale).
- **The AI tutor** — `api/tutor.js` switches its system prompt on `body.locale`, currently only
  `'en'` vs. everything-else-is-Hebrew (see `SYSTEM_HE` / `SYSTEM_EN`). A new locale needs its own
  system prompt, written and reviewed in that language, not a mechanical translation of the Hebrew
  or English one — it is instructing a live model on a clinical case.
- **RTL** — Arabic reuses the Hebrew page's RTL patterns (`.ltr-iso` for embedded Latin numerals,
  `dir` handling); Russian and French are LTR like `en/index.html`.
- **hreflang** — every page's `<link rel="alternate" hreflang="...">` block lists all locales, so
  each new page means an edit to all the *existing* pages too, not just a new one.
- **Medical copy** — the KDIGO criteria and similar clinical content need a native-speaking medical
  reviewer, not just a translator; this is body-copy accuracy, not marketing copy.

## Waitlist

**The homepage no longer collects addresses.** The signup form in `#pilot` was removed on 2026-09-07,
when the page collapsed to a single call to action. Since the public launch, sign-up in
the app needs no code: every "start" button leads to `app.meduxa.ai/?signup=1`, on the free plan.

**What the form carried is the part that must not be lost in the move.** It had a **required consent
checkbox** and, under it, the notice the Privacy Protection Law (§ 11) wants at the point of
collection: that giving the address is voluntary, what it is used for, who holds it, and that
deletion can be requested. `required` meant the *browser* blocked the `submit` event, so the handler
never saw an address nobody had consented to sending — the check was not in JS and could not be
skipped by a JS error. Consent was then evidenced server-side in `waitlist.consent_at` (nullable
`timestamptz`), sent as an ISO timestamp in the insert body, backed by the redundant
`if (!val || !consent.checked) return;`.

**None of that existed on the app side at the time this page stopped collecting**, which was tracked
as orilencovsky/Pilot#437 — the app wrote `{ email, locale }` and nothing more, so every new row
carried `consent_at = null`, i.e. no evidence behind it. That issue was closed on 2026-09-07 by
orilencovsky/Pilot#443, which moved the consent checkbox, the § 11 notice and `consent_at` onto the
app's signup screen. Rows inserted between the landing form's removal and that merge may still carry
`consent_at = null`.

Rows already in the table are unaffected, and everything below still applies to them. If a form is
ever added back here, note that adding a new column to the insert body needs the RLS `INSERT`
policy's `with_check` to keep allowing it — an unknown column makes PostgREST reject the row with a
`400` and the visitor sees the generic failure message.

### Specialty-page sign-ups

The "coming soon" pages (`/anesthesia`, `/orthopedics`) do collect an address, with the consent checkbox and the § 11 notice at the point of collection. They call the product's
`waitlist_add_interest` RPC (`p_email`, `p_interest`), and the page's `signup.interest` is the mark
stored in `waitlist.interests` (`family_medicine`, `pediatrics`, `cardiology`, `geriatrics`, `psychiatry`,
`anesthesia`, `obgyn`). The last four come from the product migration
`20261113190000_waitlist_interest_new_tracks.sql` (applied on prod by the merge of Pilot #1371; same
rule as below: a new interest key needs its migration live before the page ships).

**A sign-up page must not go live before the product's migration is applied.** The interest has to exist
as a row in the product repo's `waitlist_interest_keys` table, active (for `cardiology`, back when it was
a "coming soon" page, that row was added by orilencovsky/Pilot#1045). Without it a sign-up is saved with
no interest mark, and nobody sees an error. Gate the deploy on a read-only check:
`select key, active from public.waitlist_interest_keys where key = '<interest>';` must return one
active row. A new "coming soon" specialty needs the same row first.

### Handling a deletion request

There is no self-serve deletion endpoint and no `DELETE` RLS policy on `waitlist` — the table only
grants `INSERT` to `anon` and `SELECT` (to admins, via `is_question_v2_admin()`), so the publishable
key used by the form cannot delete a row even if it wanted to. Deletion is a manual, human step:

1. A request arrives at `privacy@meduxa.ai` — the only contact point the privacy pages name for
   this, in both languages (§ 7).
2. Whoever holds it opens the Supabase dashboard for the `MeduXa` project (`pappjpdsajkcoqrfqqqx`)
   → **Table Editor** → `waitlist`, finds the row by the email in the request, and deletes it — or
   runs the equivalent `delete from waitlist where lower(email) = lower(trim('<address>'));` in the
   SQL editor. Either path needs a Supabase account with access to this project; there is no
   separate admin tool.

   The address can also sit in a second table, `waitlist_interest_requests` (a sign-up on another
   bundle's page from an address that was already listed; Pilot `docs/claude/supabase-schema.md`).
   Once the trigger `waitlist_delete_interest_requests` is live, deleting the `waitlist` row
   deletes those too, in the same transaction. Check with
   `select 1 from pg_trigger where tgname = 'waitlist_delete_interest_requests';` — if it returns
   no row, the trigger has not shipped yet, so also run
   `delete from waitlist_interest_requests where lower(email) = lower(trim('<address>'));`.
3. Reply to the requester confirming it's done. The privacy pages promise this inside **30 days**
   (§ 5, § 7) — that clock is not enforced by anything technical, so it is on whoever is watching
   the inbox.

24-month retention (§ 5 of the privacy pages) is likewise not auto-pruned — there is no scheduled
job deleting rows past that age. Until one exists, treat it as a manual housekeeping task: query
`select email, created_at from waitlist where created_at < now() - interval '24 months';` from time
to time and delete what comes back the same way as an ad-hoc request.

## Hero demo card and the AI tutor

The question card beside the hero copy is interactive. The visitor picks one of the four answers
and gets the Socratic line written for *that* option (`data-tutor` on each `.qopt`); an expandable
panel lists the full KDIGO staging criteria. From there they may send **one** message to a live
tutor — by picking one of the suggested chips or by typing — which posts to `/api/tutor`.

That pick is taken **once**, the way the exam is sat: it sets the ✓/✕, reveals the right answer
(`.qopt.key`) if they missed it, spends the one tutor message, and reports `demo_answer_selected`.
After it the options become a review surface — clicking one only swaps the explanation, and shows
`data-review`, a neutral line that states the criterion rather than reacting as though they had
just chosen it. So each option needs **both** attributes, and the verdict, the thread and the
message quota never reset. Re-picking used to reset all three, which let a visitor brute-force
their way to the ✓ and refill the client-side quota at will.

`api/tutor.js` holds the system prompt server-side, so the endpoint cannot be driven as a
general-purpose chat. It calls **OpenRouter** (`anthropic/claude-haiku-4.5`, with
`provider.data_collection: 'deny'` so prompts only go to providers that don't train on them), not
the Anthropic API directly, since the project's keys are OpenRouter keys. **The live chat is
switched off on purpose for now**: `CHAT_ENABLED = false` in both `index.html` and `en/index.html`
hides `.qchat` and makes `send()` a no-op, so the endpoint is never called (the scripted per-option
explanations still work). To turn it back on, flip that flag in both pages and set a working key as
below. It needs
`OPENROUTER_API_KEY` set in **Vercel → Project → Settings → Environment Variables** (Production +
Preview); the old name `ANTHROPIC_API_KEY` is still read as a fallback and can be deleted once the
new one is set. Without either, the endpoint answers `503` `not_configured` and the card shows its
"the tutor is taking a short break" message. Spend is bounded on five layers:

| Layer | Limit |
|---|---|
| Client | 1 message per visitor (`MAX_MESSAGES`), not refilled by re-picking |
| Vercel Firewall | 10 POSTs/10 min per IP on `/api/tutor`, counted per region; the rule itself lives outside this repo — see `docs/firewall-rules.json` for a re-appliable record of it |
| Endpoint | Same-origin check (rejects cross-site POSTs); 300 requests/day per-instance kill-switch |
| OpenRouter key | A key used only by this site, with its own credit limit (e.g. $20) set on openrouter.ai → Keys, so the demo can never spend the app's budget |
| Model | `anthropic/claude-haiku-4.5`, `max_tokens: 300` |

At roughly 1–1.5k input + 150 output tokens per reply on Haiku 4.5 ($1/MTok in, $5/MTok out, plus
OpenRouter's fee on credit purchases), each reply costs about **$0.002**. The hard backstop isn't
the per-instance daily counter — it's the key's credit limit: once it's spent (or the account runs
out of credits) OpenRouter answers `402`/`403`, and the endpoint maps that to `503 paused`, which
the card shows as the same "taking a short break" line. Upstream error detail is logged, never sent
to the browser.

The endpoint takes a `locale` field (`he` / `en`) and switches the system prompt on it; each page
sends its own. The pages' copy and the prompt's case notes state the same KDIGO facts, so both
have to be edited together if the demo question ever changes.

Because the card grows as it is answered, the hero videos live inside a `.hero-bg` wrapper whose
height is pinned once by script — `object-fit: cover` re-crops on every height change, and without
the pin the footage visibly jumps the moment a visitor answers.

## Hero video

The hero uses two tiers, picked by `<source media="(max-width: 600px)">`, with WebM before MP4 in
each tier. To regenerate them from a raw clip:

```bash
./scripts/prep-hero-video.sh path/to/raw-clip.mp4
```

The script strips audio, scales to 1600px (desktop) and 800px (phone), and targets roughly
"desktop pair under 5 MB, mobile pair under 1 MB"; the desktop mp4 is capped at 1200 kbps (~1 MB),
since it used to come out at 4.5 MB against a 0.3 MB webm. It needs `ffmpeg` (`brew install ffmpeg`).

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and on `main` after a merge, with a read-only
token, no secrets and no network beyond checkout. It runs the same commands as before a commit:

- every `scripts/*.test.mjs` with `node --test`;
- the drift guards: `render-specialties.mjs`, `render-exams.mjs`, `render-prices.mjs` and `render-tracks.mjs` with
  `--check`, and `build-sources-page.mjs <id> --check` for obgyn, pediatrics, psychiatry, anesthesia and orthopedics;
- `node scripts/theme-build.mjs --check` (theme.css matches `theme-tokens.json`); the color ratchet and the
  token invariants run with the unit tests (`theme.test.mjs`, see "Colors and themes");
- `node scripts/check-crawler-exemption.mjs --table` (see "Language routing").

A newer push to the same pull request cancels the older run; a run on `main` is never cancelled, so
two quick merges are both checked. The daily exam-date workflow (`ima-dates.yml`) is separate; see
"Exam dates".

## Colors and themes

Colors live in `scripts/theme-tokens.json`, not in the pages. A tokenized page writes
`var(--mx-ink-text-1)` and links `/theme.css` (generated from that file) before any other stylesheet.
Tokenized: every served page (homepages, the nine specialty pages through `specialty.template.html`,
`/exams` through `exams.template.html`, `/prices` through `prices.template.html`, all the sources pages and `build-sources-page.mjs`'s own styles, the
Academy pages and stylesheets, the legal, contact and connect pages, `404.html`) and the shared scripts that
set colors (`answer-counter.js`, `consent.js`). So every page links `/theme.css`, and
`scripts/theme-ratchet.json` is empty: a raw color in any of these files fails the tests. `:root` holds
the dark-design colors the site had before theming; `theme.js` sets `<html data-theme>` on every page.

**Light and dark.** Every page loads `/theme.js` as a blocking script right after `<meta charset>`, so the
theme is set before the first paint. No page writes `data-theme` in its markup.

- **Default:** a saved choice wins (`localStorage.mx_theme`, `light` or `dark`); else the device
  (`prefers-color-scheme`), and light where the browser cannot say. A device change is followed live only
  while nothing is saved.
- **Toggle:** one `[data-theme-toggle]` button per page (44x44, moon in light, sun in dark, the label names
  the action in the page's language); `404.html` has no header and no button. Choosing the device's own
  theme removes the saved key, so the visitor follows the device again. With storage blocked the choice
  holds for the open page only. Other tabs and the back/forward cache pick the choice up.
- **Narrow screens:** under 440px the homepages move the button to the top of the mobile menu (their
  header row has no room). Under 420px the specialty, sources and exams headers take the homepage's phone
  sizes. Legal pages wrap their header links to a second row somewhat earlier than without the button.
- **Into the app:** `app.meduxa.ai` is another origin and cannot read the key, so `theme.js` adds
  `?mx_theme=light|dark` (the theme showing) to a link into the app as it is used. The app saves it as its
  own choice, over an earlier one, and removes it from the address.
- **No JavaScript, or `theme.js` blocked:** `data-theme` is not set and the button stays `hidden`, so the
  page is the pre-theme design.
- **Rollback:** revert the pull request that added `theme.js` and the button (the theme-on stage). The
  color tokens underneath then hold the same values as before, and a saved `mx_theme` key is ignored.

**Themed values.** `theme.css` also has `html[data-theme="light"]` (every **ink** token) and
`html[data-theme="dark"]` (every **paper** token); **fixed** tokens get neither. A themed value comes from,
in order: the token's own `light` (ink) or `dark` (paper) field; the role rule (`rules.tint` maps a tint's
hue; an ink shadow becomes a quarter-strength slate shadow; an ink veil becomes `rgba(240,246,250,a)`); the
`palette` value for the role, keeping the token's alpha. A token with none of these stops the build and
is named; so does a `light` on a paper token or a `dark` on an ink token. Focus and on-accent tokens
always need an explicit value.

**Checking contrast in a theme** (`--force-theme` sets it without `theme.js`):

```sh
node scripts/theme-sweep.mjs contrast --root . --force-theme light   # exit 1 on any ratio finding
node scripts/theme-sweep.mjs shots --root . --out "$TMPDIR/sl" --force-theme light --pages index.html
```

`contrast` measures text against the grounds of its ancestors (gradients at their worst stop). Text over an
image, a video or the hero is listed as `manual`: the hero line gives the worst ratio over a black and a
white frame, and ends in `LOW` when that is under 4.5 (3 for large text).

**Checking the theme switch itself:**

```sh
# data-theme in the first painted frame, for device light/dark x saved none/light/dark. Exit 1 on a mismatch.
node scripts/theme-sweep.mjs first-frame --root . --pages index.html,nephrology.html,privacy.html,academy.html
# With theme.js blocked (or --no-js) the page is the pre-theme design. --accept-block lets only the block
# option differ; --ignore drops the toggle button and its icons.
node scripts/theme-sweep.mjs capture --root . --out "$TMPDIR/blocked" --block "*/theme.js"
node scripts/theme-sweep.mjs compare "$TMPDIR/a" "$TMPDIR/blocked" --ignore "[data-theme-toggle]" --accept-block
```

A token is `mx-{ink|paper|fixed}-{role}-{n}`. The band says what ground the element sits on today:
**ink** (dark), **paper** (light), **fixed** (the same in both themes: the violet button, brand gradients,
the logo). `role` is one of the list in `theme-build.mjs` and must match the entry's `role` field.
`note` says what the token is for; section grounds have one token each, so neighbours can differ in a theme.

**Adding or changing a color in a tokenized file**

1. Write the literal in the page as usual, or edit the `base` of an existing token.
2. Add the token to `theme-tokens.json` (or pick one with the same band, role and value).
3. Map it in `theme-map.json`: `defaults` by `"group|LITERAL"`, `overrides` by id where one literal plays two
   parts (`node scripts/theme-tokenize.mjs scan <file>` prints id, line, group and literal).
   A file can extend another's entry (`en/index.html` extends `index.html`; the exams and hand-built
   sources pages extend `specialty.template.html`; the other legal, contact and connect pages extend
   `privacy.html`). An id is shared by repeated identical markup, so an override
   applies to every one of those occurrences.
4. `node scripts/theme-tokenize.mjs apply <file...> && node scripts/theme-build.mjs`, then re-render the
   pages generated from a changed template or renderer. A new page also needs the `theme.css` link: on
   its own line, or, in a minified one-line page, exactly `<link rel="stylesheet" href="/theme.css">`
   with no line break added.
5. An SVG `fill=` / `stroke=` / `stop-color=` keeps its literal and gets `data-mx-*` from `apply`;
   change both together (the tests check the pair).

A token nothing uses fails the tests, and so does a raw color in any site file (`node
scripts/theme-tokenize.mjs ratchet` lists them); map it as above. `ratchet --write` refuses to raise a count
(`--allow-raise` overrides), but the tests also require the ratchet file to stay empty.

**Rebase rule.** If a branch conflicts with a tokenized file, do not merge the colors by hand: take the other
side's file as it is and run `apply` and `theme-build` again. New literals stop `apply` until they are mapped.

**Proving that a tokenizing change changed no color**

```sh
# 1. The source, with tokens turned back into literals, equals the base commit.
#    With no file list: every mapped file and every page generated from one.
node scripts/theme-tokenize.mjs verify --base origin/main
# 2. Chrome computes the same colors (idle and scripted states, 375/768/1440, with and without motion).
node scripts/theme-sweep.mjs capture --root <checkout of the base> --out "$TMPDIR/a" --pages index.html,en/index.html
node scripts/theme-sweep.mjs capture --root . --out "$TMPDIR/b" --pages index.html,en/index.html
node scripts/theme-sweep.mjs compare "$TMPDIR/a" "$TMPDIR/b"
# 3. Screenshots for a person to look at (not a gate; needs ffmpeg).
node scripts/theme-sweep.mjs shots --root <checkout of the base> --out "$TMPDIR/sa" --pages index.html,en/index.html
node scripts/theme-sweep.mjs shots --root . --out "$TMPDIR/sb" --pages index.html,en/index.html
node scripts/theme-sweep.mjs shots-diff "$TMPDIR/sa" "$TMPDIR/sb"
```

## Fonts

The pages use three IBM Plex families, all served from `/fonts/` (no request leaves the site for a
font, so no visitor's IP reaches Google before consent):

| Family | Files | Used by |
|---|---|---|
| IBM Plex Sans Hebrew 400/500/600/700 | `ibm-plex-sans-hebrew-v12-<weight>-hebrew.woff2` and `-latin.woff2` (~5.6 KB + ~20 KB each) | every Hebrew page, and `/en/accessibility`, `/en/connect` (their body font) |
| IBM Plex Sans 400–700 (one variable file) | `ibm-plex-sans-v23-latin.woff2` (45 KB) | `/en`, `/en/privacy`, `/en/terms`; the Latin wordmark and countdown digits on the specialty pages, their sources pages and `/exams` |
| IBM Plex Mono 400/500 | `ibm-plex-mono-v23-400-latin.woff2`, `-500-latin.woff2` (~15 KB each) | labels, numbers, the `.ai` of the wordmark |

Only the Hebrew and Latin subsets are shipped: no page text needs latin-ext, Cyrillic or Greek (the one
`β` on `/nephrology` is drawn by the system font). Weight 300 is not shipped because nothing uses it.
One shared `fonts/fonts.css` is fine for every page: a browser downloads only the files whose family,
weight and `unicode-range` its text needs: ~130 KB on the Hebrew home page, ~115 KB on a Hebrew legal
page, ~175 KB on a specialty, sources or exams page (the 45 KB Plex Sans file draws only the wordmark and
the countdown digits there, as it did under Google Fonts), ~75 KB on `/en` and ~60 KB on the English
legal pages. All 11 files together are 174 KB.

- **Preload.** Each page preloads the files its first screen needs: Hebrew pages the Hebrew and
  Latin subsets of weights 400 and 700, `/en`, `/en/privacy` and `/en/terms` the Plex Sans file and
  Mono 400, `/en/accessibility` and `/en/connect` the Latin subsets of Plex Sans Hebrew 400 and 700.
  A preload that the page does not use is wasted bytes and a console warning, so change the list
  when a page's fonts change.
- **Fallbacks.** `fonts.css` also defines `IBM Plex Sans Hebrew Fallback`, `IBM Plex Sans Fallback` and
  `IBM Plex Mono Fallback`: local Arial / Courier New with `size-adjust` and ascent/descent/line-gap
  overrides matched to Plex, so the swap from the fallback to the real face (`font-display: swap`)
  moves almost no text (layout shift). Every font stack names its fallback right after the Plex
  family, e.g. `'IBM Plex Sans Hebrew', 'IBM Plex Sans Hebrew Fallback', sans-serif`; keep that pattern
  in new CSS.
- **Caching.** `vercel.json` serves `/fonts/*.woff2` with `Cache-Control: public, max-age=31536000,
  immutable`. The file names carry the upstream version (`v12`, `v23`), so **never overwrite a woff2
  in place**: a changed file gets a new name, and `fonts.css` and the preloads point at it.
  `fonts.css` itself is not immutable.
- **License.** IBM Plex is under the SIL Open Font License 1.1 (`fonts/OFL.txt`), which allows
  self-hosting and subsetting; keep the license file next to the fonts.
- **Regenerating.** `fonts/README.md` records the source URLs and steps: fetch Google Fonts' CSS2 for
  the families with a current Chrome user agent (so it answers with woff2 and per-subset
  `unicode-range` blocks), download the `hebrew` and `latin` files, copy the `unicode-range` values
  into `fonts.css`, and recompute the fallback overrides if the metrics changed.
- `scripts/fonts.test.mjs` guards this: no page, script or `vercel.json` names Google Fonts, every
  file `fonts.css` or a preload references exists, and every page links `fonts.css` with at least one
  preload of a file it lists.

## Editing conventions

- **Both languages, every time.** `index.html` (Hebrew, the root) and `en/index.html` are independent
  files. A copy or layout change made in one must be mirrored in the other, or the two drift.
- **RTL is real, not flipped.** The Hebrew page is authored right-to-left; check it in a browser
  rather than assuming a mirrored desktop layout holds up.
- **Phones are the tight case.** The `<=600px` breakpoint is tuned against SE-class viewports —
  re-check the nav row and the waitlist input at that width after any change.
- Keep the site **dependency-free**. No bundler, no framework, no CDN scripts.

## Security headers

`vercel.json`'s first `headers` rule applies to every path (`/(.*)`): `X-Content-Type-Options: nosniff`,
`X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, a `Permissions-Policy`
turning off camera/microphone/geolocation/payment/usb (none of which this site uses),
`Strict-Transport-Security: max-age=63072000` (two years, no `includeSubDomains` — `app.meduxa.ai` is
a separate Vercel project, so forcing HTTPS on every subdomain of `meduxa.ai` from here was judged
out of scope for this repo). A second rule adds an enforced `Content-Security-Policy`, but only when
the host is `meduxa.ai` / `www.meduxa.ai`: preview deployments (`*.vercel.app`) get no CSP, because
the Vercel Toolbar injects `vercel.live` scripts and a websocket there that the policy would block.
So **a CSP violation only shows up in production** — after adding an origin, check the console on
the live site too.

The CSP is built from every external origin the pages actually load or contact, since the site has
no bundler and its inline `<script>`/`<style>` blocks mean `script-src`/`style-src` need
`'unsafe-inline'` (no nonces are possible on hand-authored static HTML — a tradeoff, not an
oversight):

- Fonts are self-hosted: every page links `/fonts/fonts.css` and its woff2 files, covered by `'self'`
  in `style-src` and `font-src`. No font origin is listed (see "Fonts"); `scripts/fonts.test.mjs`
  fails if a page or `vercel.json` names Google Fonts again.
- Icons are self-hosted: `/ph.css` draws the Phosphor glyphs as CSS masks from `data:` SVGs, which
  `img-src` already allows. No third-party icon origin is needed.
- `https://www.googletagmanager.com` and `https://www.clarity.ms` / `https://*.clarity.ms` — GA4 and
  Microsoft Clarity, loaded by `consent.js` only after opt-in. Clarity's tag itself loads from a
  `scripts.clarity.ms` subdomain, hence the wildcard rather than just `www`.
- `https://www.google-analytics.com`, `https://*.google-analytics.com`, `https://*.analytics.google.com`
  — GA4's regional collection endpoints (`img-src` and `connect-src`). `https://*.googletagmanager.com`
  is in both too, per Google's gtag.js CSP guide (gtag contacts it once the property has linked
  destinations). If Google Signals is ever turned on, add `https://stats.g.doubleclick.net`.
- `https://*.clarity.ms` and `https://c.bing.com` — Clarity's own data collection (`connect-src`).
- `https://pappjpdsajkcoqrfqqqx.supabase.co` — the specialty-page waitlist inserts (`connect-src`).

**Any new third-party origin has to be added to this policy or it is silently blocked** — a script,
stylesheet, font, image, or fetch/XHR target that isn't listed simply fails to load, with only a
browser-console CSP violation to explain why. If the new origin is also a tracker, it belongs
alongside `consent.js` and privacy pages § 4 too, the same rule the Legal pages table above already
states. `/_vercel/insights/script.js` and `/api/tutor` are same-origin and covered by `'self'`.
Links to `app.meduxa.ai` are plain navigation (`<a href>`), which CSP does not restrict, so they need
no entry.

## Analytics

Two layers, with different consent rules.

**Vercel Web Analytics — every visitor.** Wired inline on both landing pages, the
eight specialty pages, their sources pages, `/exams` and `/prices` (the shim plus `/_vercel/insights/script.js`). Cookieless, no visitor id, so it
needs no consent. It has to be switched on under **Vercel → Project → Analytics**; the path is
served by the platform, so it 404s on a local static server. Custom events, all through
`va('event', { name, data })`:

- `cta_click` — `data.placement` is `nav`, `hero` or `closing`, read from the button's `data-cta`
  attribute. This is the landing→app click-through measure. A new "start" button needs a `data-cta`
  value in **both** languages or it is not counted. No `#tracks` card carries `data-cta`: from the
  specialty-pages change, the nephrology card goes to `/nephrology` rather than to the app, so a card
  click fires `track_click` only, not `cta_click`. Between 2026-10-07 and that change the nephrology
  card did carry `data-cta="hero"` (the app's placement vocabulary is closed), so `hero` counts in
  that window include card clicks; from then on `hero` is the hero button alone. The visit then
  reaches the app through `/nephrology`'s own buttons, counted by `nephro_app_click` below.
- `track_click` — `data.track` is the track `id` from `tracks.json` (`nephrology`,
  `family-medicine`, `pediatrics`, `cardiology`, `geriatrics`, `psychiatry`, `anesthesia`, `obgyn`), `data.via` is `card` (a `#tracks` card) or `chip`
  (a hero chip). On the Hebrew page a `chip` click means the visitor went to the specialty page; on
  `/en`, and on both pages before the chips were linked directly, it is a jump to the card, so do not
  compare the two periods. `via` is deliberately not called `placement`, so it is never joined with
  `cta_click`'s.
- The same buttons link to `app.meduxa.ai/?signup=1&src=landing&pl=<placement>`. The app reads
  `src`/`pl`, carries them through signup, and records one row per NEW account in its
  `signup_sources` table (Pilot repo, `src/signupSource.js`). That is the other half: clicks here,
  accounts there. The vocabularies are closed on the app side, so a new placement value needs a
  migration there before it is recorded.
- `tutor_reply_shown`, `demo_answer_selected` — the hero demo card.
- `fm_signup` — a successful (or already-listed, HTTP 409) waitlist insert on `/family-medicine`.
- `peds_signup`, `peds_home_click` — the same two events on `/pediatrics` (`data-peds-cta`).
- `cardio_signup`, `cardio_home_click` — the same two events on `/cardiology` (`data-cardio-cta`).
- `anes_signup`, `anes_home_click` — the same pair on `/anesthesia`.
- `geri_app_click`/`geri_home_click`, `psych_…`, `obgyn_…` — the app buttons and the way home on `/geriatrics`,
  `/psychiatry` and `/obgyn` (they sent `…_signup` while they collected addresses).
- `nephro_app_click` — `data.placement` is `hero` or `closing`: which of `/nephrology`'s two
  "start" buttons sent a visitor to the app (`app.meduxa.ai/?signup=1&src=landing&pl=hero|closing`,
  the same `pl` values the app already accepts). Kept apart from `cta_click`, which is the homepage's
  measure, so the two funnels are not mixed.
- `nephro_home_click` — `data.placement` is `logo` or `nav`: which route back to the homepage a
  `/nephrology` visitor used (`data-nephro-cta`).
- `fm_home_click` — `data.placement` is `logo` or `nav`, read from the link's `data-fm-cta`
  attribute: which route back to the homepage a `/family-medicine` visitor used. Kept separate from
  `cta_click` since these links go to `/`, not to the app, so they are not part of that
  landing→app click-through measure. `/family-medicine/sources` sends it too, for its own logo and nav.
- `nephro_sources_click`, `fm_sources_click` — the links on `/nephrology/sources` and
  `/family-medicine/sources` that are neither logo/nav nor (on nephrology) the app button, which
  keeps `nephro_app_click`. `data.placement` names the link: `sources_more` on both;
  `sources_crumb`, `sources_nav` and `sources_closing` (to the sign-up on `/family-medicine`) on
  family medicine.
- `geri_sources_click` — the same on `/geriatrics/sources` (`data-geri-cta`): `sources_crumb`,
  `sources_nav`, `sources_more` and `sources_closing`; its logo and nav send `geri_home_click`.
- `obgyn_sources_click` — the same on `/obgyn/sources` (`data-obgyn-cta`): `sources_crumb`,
  `sources_nav`, `sources_try` (the link under the citation example), `sources_more` and
  `sources_closing`; its logo and nav send `obgyn_home_click`.
- `peds_sources_click`, `psych_sources_click`, `anes_sources_click` — the same on
  `/pediatrics/sources`, `/psychiatry/sources` and `/anesthesia/sources` (`data-peds-cta`,
  `data-psych-cta`, `data-anes-cta`), with the same placements; `/pediatrics/sources` adds
  `sources_fm` (the Nelson card's link to `/family-medicine/sources`). Their logo and nav send
  `peds_home_click`, `psych_home_click` and `anes_home_click`.
- `exams_click` — the links on `/exams` that carry `data-ex-cta` (all but the footer). `data.placement` is
  `logo`, `nav`, `nav_tracks`, `crumb`, `row` (the specialty name), `row_sources`, `row_ima` (a row with no date yet),
  `facts_ima`, `closing`, `next` (the specialty in the hero's next-exam box), `hero_app` (the hero's app sign-up
  button, `pl=hero`; the app records `pg=exams` from `<html data-page>`) or `hero_ima` (the hero's link to the IMA
  calendar for Stage B and other specialties); on a specialty row and on `next`, `data.track` names the track.

**Google Analytics 4 + Microsoft Clarity — only after opt-in.** The specialty pages' sample-question
widget sends `<prefix>_sample_question` (`fm_`, `peds_`, `nephro_`, `cardio_`) through `gtag` when a
visitor picks an option, with `{ result, answer, q }`: `result` is `right` or `wrong`, `answer` the
option key picked, `q` the question's number (1-based; `fm_sample_question` gained `q` with the
specialty-pages change). It fires only when `gtag` exists, i.e. after consent. Every page loads `/consent.js`
instead of the tags themselves. It shows a bilingual banner (accept and decline with equal weight),
stores the choice in `localStorage.mx_analytics_consent`, and injects GA4 (`G-XGGFVEFFWZ`) and
Clarity (`yhjkv4kj7h`) only on `granted`. Undecided or `denied` loads nothing. The privacy pages
link to `window.mxConsent.open()` so a visitor can change their mind; withdrawing a grant reloads
the page, since a loaded tracker cannot be unloaded. Why a gate: both trackers set cookies and a
persistent id, and the edge router sends EU traffic to `/en` (GDPR), on top of Israel's Amendment 13.
GA4/Clarity were first added without a gate on 2026-09-17 (PR #25) while § 3 still said there was no
tracking; this gate and the § 2–§ 4 rewrite closed that. Neither the gate nor the privacy text has
been reviewed by a lawyer.

- `prices_click` — the links on `/prices` that carry `data-pr-cta` (all but the footer). `data.placement` is `logo`,
  `nav`, `nav_start`, `crumb`, `panel` (the button under a price table; `data.track` names the specialty),
  `facts_terms`, `facts_guarantee`, `facts_cancellation` or `closing`. In the app's links `pl` is only `nav`, `hero`
  or `closing`, and the app records `pg=prices` from `<html data-page>`.

## Prices page (/prices)

`prices.html` is generated: `node scripts/render-prices.mjs` fills `prices.template.html` from `prices.json`
(`--check` exits 1 on drift; tests: `scripts/render-prices.test.mjs`). Specialty names and exam dates come from
`tracks.json`, so the daily date workflow renders this page too.

- **The app charges what its own price table says, not this file.** `prices.json` must match the price version in
  force there. Change both on the same day; the test pins the approved amounts.
- `levels` hold the regular prices per time band: more than 90 days to the exam, 30 to 90 (both ends included),
  fewer than 30. The launch price is computed: `launch.percent` off, rounded down to a whole shekel.
- After `launch.lastDate` (Israel date) the page script adds `html.launch-over`, and the launch prices and texts
  disappear by themselves. The regular price is labelled as the price after the launch, never struck through: it was
  not charged before (purchase terms, section 4.3). When convenient, remove the launch part from the data as well.
- `estimate` on a specialty covers a sitting the IMA has not published: it is used until `tracks.json` holds a
  sitting later than `after`. With two exam dates in one sitting, the later one counts.
- A `live` track with no price, or a price for a track that is not live, fails the render.
- Without JavaScript every specialty's table is on the page and the picker is a list of links to them. The plan
  lines are the app's own words (`src/payments/payMessages.js` in the product repo).

## Exams page (/exams)

`exams.html` lists every track's exam in date order, with a day count per row. It is generated, like
the specialty pages: `node scripts/render-exams.mjs` fills `exams.template.html` from the `exam`
objects in `tracks.json` (`--check` exits 1 on drift), so a date fixed in `tracks.json` reaches
`/exams` and the specialty page together once both renderers run. The title and heading years come
from the dated exams. A row links to its sources page when `specialties/<track>.json` has
`sourcesHref`. The shell (styles, nav, footer, motion code) was copied from
`family-medicine/sources.html`; copy later shell changes in by hand. Tested by
`scripts/exams.test.mjs`. Linked from the footers of the home, specialty, sources, legal and `/connect` pages,
from the line under the study tracks on the home page, and from every dated countdown
(`כל מועדי הבחינות`). The row order is fixed when the page is rendered; once a sitting passes, the page script
moves its row to the end and says the next date is coming, until `tracks.json` gets the new date.
`exams.template.html` is in `.vercelignore`, like `specialty.template.html`.

Search snippet (2026-12-12): Search Console showed `/exams` on Google's first page for searches like
`מועדי בחינות שלב א 2027` and `מועדי בחינות שלב ב 2026` with almost no clicks. So the title says `שלב א` without the
geresh (how it is typed), the meta description is the dates themselves (`snippetDates()`: Stage A first, then the
sub-specialty part A sittings, part B left out for length), and the hero shows the nearest sitting with its day
count, an app sign-up button and a line sending Stage B / internal medicine / other specialties to the IMA calendar
(the page lists only MeduXa's tracks). The next-exam box is served with the first dated sitting; the page script
moves it to the first one still upcoming and hides it when none is.

## Sources pages (/cardiology/sources, /nephrology/sources, /family-medicine/sources, /geriatrics/sources, /obgyn/sources, /pediatrics/sources, /psychiatry/sources, /anesthesia/sources)

`<track>/sources.html` is a static page served at `/<track>/sources` (thanks to `cleanUrls`): the
sources behind a track's explanations, its exam date and a way to the track page. Each reuses the
styles, nav, footer and countdown script of its track page.

- `cardiology`, `nephrology`, `family-medicine` and `geriatrics` were built by hand (geriatrics by a
  one-off script that became the generator below). After a template change that matters there, copy
  it in by hand.
- `obgyn`, `pediatrics`, `psychiatry` and `anesthesia` are generated:
  `node scripts/build-sources-page.mjs <id>` (`--check` exits 1 on drift).
  The script takes the shell from the rendered `<id>.html` (cutting out the sample-question code and
  the hero video pin), the exam, the source titles and `launchOffer` from `tracks.json`, the
  analytics prefix, `examBased`, `cmpReview` and the first sample question's citation line (its `citation`, or the
  caption of the first source figure in its explanation, as on pediatrics) from
  `specialties/<id>.json`, and the copy from its `CONTENT` object. A `launchOffer` adds the
  family-medicine page's launch-price words to the closing line; a `cmpReview` claim (shown on the
  track page) is repeated in the questions line, and the script refuses a page that would make
  either promise without its source. Every sources page, hand-built or generated, links the IMA's
  official syllabus page for its specialty (never calling the list the syllabus); pediatrics also links
  the Ministry of Health's vaccine guide. To add a track, add a
  `CONTENT` entry (only facts the repo already states), run the script, then set `sourcesHref` and
  add the sitemap entry and a `PAGES` row in the test. It refuses the
  four older pages, which are not in `CONTENT`. Re-run it after a change to `specialty.template.html`
  or to a track's sources in `tracks.json` (the test fails until you do). It is not part of the daily date check.

Dates: the daily check (`scripts/check-ima-dates.mjs`, see "Exam dates") swaps the old date for the
new one as text in `data-exam-date` and every `dd.mm.yyyy`, so a sources page shows no date other
than its own exam's. `scripts/sources-pages.test.mjs` checks each page's canonical URL, JSON-LD, exam
name and dates and sources (against `tracks.json`), that no other date appears, the inlined countdown
(against `scripts/countdown.mjs`), the "not an official list" line, the expert-review claim (only
where the track page makes it), the past-exam sentence (only where `examBased` is set), any
citation example (against the sample questions), the IMA syllabus link where a page has one, links to
another track's sources page (only for a shared source), the 44px breadcrumb rule, the link from the track
page (`sourcesHref` in `specialties/<track>.json`) and the sitemap entry.

## License

Private project. All rights reserved.
