# Meta Pixel: disabled setup and activation

The Pixel ID in `consent.js` is intentionally empty. With no ID, no marketing prompt, SDK request, or Meta event is made. Existing Google/Clarity consent is separate and does not authorize Meta. The privacy text describes Meta only if the option is enabled.

Before setting an ID, confirm the correct Meta business and dataset, review the Hebrew and English privacy disclosures and the information shared, and configure Meta's Automatic Advanced Matching and automatically detected events off. The browser SDK can send the current URL (including query strings), referrer, IP address and other browser/device data. Review real network requests and Meta Events Manager using test traffic before any production activation. Do not put personal or medical data in URLs or event payloads.

The prepared integration fires only `PageView`, on the public production domain and outside the 404 page, after separate advertising opt-in. It intentionally does not transmit a form field, email, health information, `Lead`, `CompleteRegistration`, or `Purchase` event. It does not integrate the separate app or Supabase. Browser events are not evidence of registration or payment; those conversions need separately verified app/payment integration, privacy review, consent handling across domains and duplicate prevention.

Verify default refusal, analytics-only consent, ad acceptance, withdrawal, blocked storage, back/forward navigation, separate-tab revocation, and normal account flows. Test the dataset's actual event and URL payload and browser security policy in a safe test environment. Request an explicit production approval for activation.
