# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Israeli medical residents preparing for the Stage A (שלב א׳) board exam in their specialty. Typical
scene: a tired resident on a phone, one hand, between shifts, arriving from a WhatsApp link or a
search result; also at a desk on a laptop. They want to know quickly whether MeduXa covers their
exam and whether the questions are worth their time.
Secondary: sub-specialty candidates (nephrology) and medical students on the academy pages
(`academy/`: medical finals, study plan, wellbeing). They do not set the site's priorities.

## Product Purpose
meduxa.ai is the public marketing site for MeduXa, a source-grounded, AI-powered board-exam prep
platform; the product itself runs at app.meduxa.ai (separate private repo `orilencovsky/Pilot`).
Success for a visit: on a live track, the visitor starts free in the app (click-through to
app.meduxa.ai, measured as `cta_click` with a `pl=` placement); on a "coming soon" track, a
consented e-mail sign-up.

## Positioning
Content depth in a calm, modern shell: real exam-style questions with specialist review,
explanations that quote the allowed literature verbatim, spaced review, and a Socratic AI tutor.
Competitors win on content and lose on craft; MeduXa keeps the content and refuses dense, dated
screens. Made by doctors, for doctors.

## Operating Context
- Hebrew is the root language (RTL, `/`); English is a full translation under `/en`.
- One template (`specialty.template.html`) renders every specialty page from `specialties/*.json`
  and `tracks.json` (`node scripts/render-specialties.mjs`). Tracks are "live" or "soon"; on
  2026-12-13 four are live and five are soon.
- Exam dates come from the IMA calendar and are checked daily by CI; each specialty page shows a
  countdown to its exam.
- Links travel mostly through WhatsApp; each page has its own link-preview card (`og-*.png`).
- The site is the only indexed MeduXa surface (SEO, `llms.txt`, sitemap).

## Capabilities and Constraints
- Static HTML on Vercel (`cleanUrls`), inline CSS and JS per page, self-hosted fonts, a strict CSP;
  no framework, no build step beyond the renderer scripts.
- The repo is PUBLIC: never put invite codes, secrets or private data in it.
- Live elements: answer counter (`answer-counter.js`), exam countdown, an interactive sample
  question, and a live AI tutor endpoint (`api/tutor.js`).
- Consent banner (`consent.js`) gates analytics (GA4, Clarity, Vercel Insights).
- No launch-price copy on live tracks. Pricing for paid plans is not decided yet.

## Brand Commitments
- The app's brand binds the site too (confirmed 2026-12-13): cyan brand primary, Heebo for body
  text, IBM Plex Mono for numerals, "one accent on one action, hairlines over shadows, colour only
  where it means something" (Pilot `docs/design-system/ui-direction.md`). Not gamified, not dense.
- Known drift, not intent: the site today uses IBM Plex Sans Hebrew and violet (#4a38c9) buttons
  with glow shadows. Bring it toward the app's brand when those surfaces are next worked on.
- Name: MeduXa.ai (formerly MedBoard IL; the repo name is historical).

## Evidence on Hand
- Live usage counts from the answer counter (real data; never hard-code or inflate them).
- Real exam dates and per-specialty source lists (books and guidelines) in `tracks.json`.
- Sample questions per specialty in `specialties/*.json` and `docs/sample-questions/`.
- Team photos of the real team in `team/`; Socrates tutor avatar; hero videos.
- No testimonials, reviews, customer logos or outcome statistics exist. Do not invent any.

## Product Principles
1. Answer "does this cover my exam, and is it good?" before anything else.
2. Show the product working (a real question, a real cited source) instead of describing it.
3. Calm, clinical restraint: content depth, not decoration.
4. Hebrew-first and mobile-real; English is a first-class translation.
5. One template for every specialty: a change must work for all tracks, live and soon.

## Accessibility & Inclusion
A published accessibility statement (`accessibility.html`, `en/accessibility.html`) covers the
site: WCAG AA contrast, named controls, visible focus, reduced motion honoured, colour never the
only signal. Mixed Hebrew/Latin text needs bidi isolation (`ltr-iso`).
