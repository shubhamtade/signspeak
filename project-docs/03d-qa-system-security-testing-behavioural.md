# 03d - Interview Q&A: System Design, Security and Privacy, Testing, Accessibility, Behavioural

---

## Topic 10 - System design and scaling

**Q91. How would you scale this to a million users?**
Recognition already scales for free because it runs on each user's device. What needs scaling is the backend: serve static assets and model files from a CDN, keep the API stateless behind a load balancer, move training to a job queue with workers, store weights in object storage, use a managed MongoDB cluster with replication, and rate-limit the LLM routes. LLM cost is the main variable cost, so cache and cap usage.

**Q92. Where would the model files be hosted?**
Versioned, immutable files in object storage (S3 or similar) behind a CDN, with a small manifest endpoint that points to the latest version, instead of weights inside database documents. Clients compare the version id in the manifest and download only on change, as the current code does with `/models/latest`.

**Q93. How would you make it work fully offline?**
Add a PWA: a service worker (Workbox via vite-plugin-pwa) that precaches the app shell, the MediaPipe wasm files and `.task` models, which I would self-host instead of using CDNs, plus model weights in IndexedDB. Contribution uploads go to an IndexedDB queue and sync when online. LLM features are the only ones that need a network (unless using local Ollama).

**Q94. When would you move inference to a Web Worker?**
Now the forward pass is under a millisecond, so the main thread is fine. If I switch to a CNN or Transformer, larger vocabularies or run several models, inference could exceed a frame budget and cause jank. A Worker with transferable typed arrays, optionally with OffscreenCanvas and MediaPipe in the worker, keeps the UI responsive.

**Q95. How would you handle model updates after a new training run?**
Models are versioned per kind. The client asks for the latest manifest, and if the id differs from the cached one it downloads the new weights and replaces its cache. A production setup would add a staged rollout, a check that `features_version` and `input_dim` match the client code, and the ability to roll back by deleting the bad version.

**Q96. How would you add more languages such as ASL?**
The pipeline is language-agnostic: landmarks, features and classifiers do not know the language. Add a language field to contributors, samples and models, train separate models per language, and let the user choose. ASL has public datasets that could be used to bootstrap, though fingerspelling and vocabularies differ.

**Q97. What would you monitor in production?**
API latency and errors per route, LLM latency, error rate and token usage, training duration and failures, model download counts, client-side FPS and prediction-latency histograms (anonymised), and the rate of low-confidence predictions as a proxy for accuracy drift.

---

## Topic 11 - Security and privacy

**Q98. What is the core privacy guarantee?**
Camera frames never leave the browser; there is no upload path for video or images. Only landmark numbers are sent, only after explicit consent, under an anonymous contributor id. Landmarks can still be sensitive (they describe body movement), so they are treated as personal data in the consent text and can be deleted by the contributor.

**Q99. What is the DPDP Act and how does it show up in the product?**
India's Digital Personal Data Protection Act 2023. It requires clear consent, purpose limitation, the right to erasure, and verifiable guardian consent for minors. The app has an explicit consent screen with a version string, rejects under-18 registrations without guardian consent, collects minimal data (no names or email), and provides delete-all. I would still want a legal review before public launch.

**Q100. How are API keys protected?**
The NVIDIA key lives in `backend/.env`, which is not committed, and is read by the server only. The settings API never returns a key; it returns only a masked form and a flag. The browser never sees it. A gap: if a user types a key into Settings it is stored in MongoDB as plain text; production should use a secrets manager or encrypt at rest.

**Q101. What are the biggest security gaps right now?**
No authentication or authorisation on any endpoint; the contributor token is created but not enforced; no rate limiting; delete endpoints are open; settings and LLM routes can be called by anyone who can reach the server. That is acceptable for a local demo but must be fixed before public deployment with JWT reviewer accounts, enforced contributor tokens, rate limits and HTTPS.

**Q102. How do you protect against prompt injection?**
The assistant has no tools and no access to data besides the user's own memory, so the blast radius is small. The gloss route sends only a fixed system prompt and a list of validated glosses. Memory extraction takes model output and parses only a JSON list of short strings, capped at 5 items of 300 characters. A user could still make the assistant store false facts about themselves, which only affects their own experience.

**Q103. Is there any injection risk in the database layer?**
Queries are built from typed Pydantic values and motor parameters, not string concatenation, so classic SQL-style injection does not apply. Mongo operator injection is limited because bodies are validated models and path ids go through `ObjectId` conversion. List filters accept plain strings only.

**Q104. Is it safe that the camera runs in the browser?**
`getUserMedia` requires a secure context (HTTPS or localhost) and explicit user permission, which the browser enforces. The app only uses video, requests no audio, stops all tracks on page exit, and shows friendly messages when permission is denied.

---

## Topic 12 - Testing

**Q105. What is your testing strategy?**
Three layers: pure-logic unit tests in both languages (features, committer, segmenter, sentence rules), integration-level trainer tests with synthetic data, and a live smoke test that exercises the real HTTP API and database. The most valuable test is the Python-to-JavaScript parity fixture.

**Q106. Explain the parity test in detail.**
Python builds deterministic synthetic frames, computes expected static and dynamic features, and writes them with the inputs to `docs/fixtures/features_fixture.json` the first time pytest runs. After that, pytest checks Python against the file and vitest loads the same file and checks the JavaScript functions, both within 1e-4. If either implementation drifts, one of the suites fails.

**Q107. What does the smoke test do and what did it catch?**
It registers three throwaway contributors, uploads synthetic static and dynamic samples, trains both models, fetches weights and the latest manifest, runs one chat turn with the memory flow, and deletes all it created. It exposed that the backend lowercased all labels, so fingerspelling letters `A` and `B` were stored as `a` and `b`; this was fixed with `norm_label`, which keeps single-character static labels uppercase.

**Q108. Why are synthetic-data tests not enough?**
They prove the code runs and that shapes, exports and decision logic work, but synthetic classes are artificially separable, so a 0.9 or better accuracy assertion says nothing about real signing. Real accuracy needs real recorded data and signer-independent evaluation, plus usability testing with Deaf ISL users.

**Q109. How would you test the real-time loop?**
Record landmark sequences from real signing sessions, store them as fixtures, and replay them through the recognisers in tests with controlled timestamps to assert committed letters and segmented words. At UI level, use Playwright with Chrome's fake video device. Measure end-to-end latency from sign end to text as an acceptance metric (the requirements target was under one second).

**Q110. How do you keep tests from touching real data?**
The pytest suite never touches the database or network. The smoke test creates its own contributors and models and cleans them up in a `finally` block, even on failure.

---

## Topic 13 - Accessibility

**Q111. How did you design for Deaf and hard-of-hearing users?**
Everything important is visual: a large current-letter display, a confidence ring that fills during the hold, state badges (Ready, Signing, Thinking), large text output in Conversation mode, high-contrast and large-text switches, and no feature requires sound. Vibration feedback on commit is available where supported. Audio (TTS) is for the hearing partner.

**Q112. How do you make the UI keyboard and screen-reader friendly?**
Standard semantic controls (buttons, inputs, labels) where possible and a keyboard shortcut (D) for the debug panel that is ignored while typing in inputs. I would be honest that a full audit with a screen reader and WCAG checks has not been done yet and is a next step.

**Q113. What about people who cannot sign clearly or at all, or hearing users?**
Conversation mode supports typed and speech-to-text replies so the hearing person can respond, shown at a large size and flippable for a phone laid between two people. Practice and the assistant also help hearing learners.

**Q114. What accessibility limitations remain?**
No facial-expression recognition, a Hindi interface only partly translated, a dependency on a reasonably lit scene and a working camera, and a single dominant-hand mirroring assumption. Real Deaf community review is needed before any claim of usefulness.

---

## Topic 14 - Behavioural and project-specific

**Q115. What was the biggest technical challenge?**
Keeping the browser's features identical to the training features, and turning noisy per-frame predictions into reliable events. I solved the first with a shared spec and fixture-based parity tests in both languages, and the second with smoothing, hold-to-commit with a release rule, a motion-based segmenter and a three-way confidence policy.

**Q116. Why not use TensorFlow.js as the requirements document said?**
TF.js adds a large dependency, model converter compatibility risks (some layers do not convert), and more time to debug, with one day to deliver. For landmark vectors a scikit-learn MLP exported as JSON is small, fast and enough for v1, and I can swap in TF.js later because the interface is just probabilities for features. The honest cost is a simpler model for word signs.

**Q117. How do you know the accuracy is real?**
I do not claim it yet. A real number needs recordings from multiple signers, a signer-independent split (train and test on different people), top-1 and top-3 reported on held-out signers, a confusion analysis, and ideally a final test with signers who never contributed any data. The app records the split type next to each metric so a random-split number cannot be mistaken for a headline.

**Q118. What would you improve with another month?**
Collect real ISL data with Deaf signers and an ISL expert reviewing; then compare the MLP against a 1D-CNN or GRU; add the PWA and self-hosted MediaPipe assets; IndexedDB storage; authentication; Playwright tests; personal calibration; and continuous signing with a CTC-style or segmentation model.

**Q119. What would you do differently if starting again?**
Define the data collection protocol and recruit signers first, because data, not code, is the bottleneck. I would also build the fixture-based parity test on day one and a latency measurement harness early.

**Q120. How did you use AI tools, and how did you make sure the result is correct?**
I used Claude Code with a team of specialist agents and shared memory files for continuity. I treated their output as a draft: I defined contracts, reviewed code, and relied on tests (parity, trainer, smoke) and on running the app. Bugs found this way include the label casing issue and the retired model. I can explain every component myself.

**Q121. How would you handle a disagreement between data contributors on how a sign is made?**
ISL has regional variants. Record a `variant` field per sample (the schema has one), use the ISLRTC dictionary as the reference form, have a fluent signer review disputed samples, and either train variants as separate classes mapped to the same word or choose the reference form for v1 and document it.

**Q122. A user says the app typed the wrong letter. What do you check?**
Lighting and framing (Setup checks), whether the right dominant hand is selected, the debug panel for the top-3 and confidences, whether the letter is among the confused pairs in the model's metrics, and whether the data for that letter came from few signers. Remedies: record more samples of that letter, switch to careful mode, or retrain.

**Q123. How do you deal with ethical concerns?**
Be clear this is not an interpreter, label demo gestures as non-ISL, avoid overclaiming accuracy, ask consent and offer deletion, involve the Deaf community in data and evaluation, and do not use it for medical, legal or emergency communication. Sign language technology built without the community risks being unhelpful or disrespectful.

**Q124. Where do you see this project in a year?**
A community-built ISL dataset with consented, reviewed contributions; a PWA that works offline on phones; a validated vocabulary of a few hundred signs with published signer-independent results; and a partnership with an ISL teaching organisation for review and real-world testing.
