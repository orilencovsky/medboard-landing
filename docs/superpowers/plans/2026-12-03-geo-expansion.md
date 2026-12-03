# MeduXa GEO Expansion Implementation Plan

**Goal:** Improve verifiable public discovery while protecting private content and preserving product behavior.

**Architecture:** Build on PR #102. Generate catalog-specific AI-readable text from `tracks.json`; keep factual product prose conservative and reviewable. Each subsequent phase gets its own change and review.

**Constraints:** No production deployment, merge, production database changes, invented credentials or pricing; app remains excluded from indexing. Independent review is required before advancing phases.

## GEO-01 — baseline
- Run PR tests, existing generator checks, crawler checks and record failures separately from network/environment limitations.
- Inspect robots, sitemap, headers, canonical, hreflang and JSON-LD in live responses; record geography, user agents, and Search Console coverage only where actually measured.
- Review the PR's tests for false positives and blind spots; obtain independent review before closing the phase.

## GEO-02 — public catalog and AI summaries
- Add deterministic generation of both llms files from `tracks.json`, including status, names, stages, exam dates and source titles when present; never infer missing data or commercial terms.
- Verify status changes, missing dates, source edits, unknown statuses and stale generated files with tests. Wire `--check` into CI and document regeneration.
- Run full tests and generator checks, compare output to source, obtain independent review, and propose a draft PR based on #102.

## GEO-03/04 — Academy and useful content
- Audit existing pages and sources, define information architecture and design consistent RTL/mobile templates. Prepare original evidence-backed content with verifiable dates and reviewed sample questions. Release iteratively after editorial and clinical review.

## GEO-05 — authority
- Inventory verified authors and reviewers; publish only approved credentials, review dates and validation methodology, with a maintenance owner.

## GEO-06 — attribution
- Trace current landing-to-Pilot signup flow and privacy/consent behavior; agree on compatible source classifications and tests before any database migration. No production Supabase changes without explicit approval.

## GEO-07 — monitoring
- Establish Search Console indexing and organic traffic baseline, define repeatable AI prompt sampling and citation metrics, and connect registration/conversion reporting only after data access and attribution validation. Separate direct measurement from estimates.
