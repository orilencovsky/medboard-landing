# GEO foundation implementation plan

**Goal:** Correct MeduXa's exam calendar and the ChatGPT referral signal across the nine public specialty pages.

- [ ] Pin the confirmed exam sessions in regression tests: Orthopedics June 8, Cardiology Part B December 16 and Nephrology Part B January 14.
- [ ] Store Part B as a separate IMA-matched sitting; render and sort independently in the exam hub and its structured data. Keep each package's existing access status.
- [ ] Regenerate the orthopedics pages; remove the duplicated hard-coded Part B date from cardiology's sources text and link to the hub.
- [ ] Accept the exact `chatgpt.com` UTM alias on the landing and app parsers. Verify first-touch preservation across navigation, without rewriting historical unknown referrals.
- [ ] Run all unit/render checks, then validate the mobile preview and verify a test signup through first answer before using the attribution for conversion reporting.
- [ ] Separately establish an independent pre-release benchmark: two prompts per specialty, then repeat at two and four weeks. Keep ChatGPT mentions/links, Google AI clicks, and app conversions distinct.
