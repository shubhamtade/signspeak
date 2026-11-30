# 03a - Interview Q&A: Project, Frontend, Computer Vision

Format: basic to advanced within each topic. Answers are short model answers; adapt to your own words.

---

## Topic 1 - Project explanation and elevator pitch

**Q1. Explain SignSpeak in 30 seconds.**
SignSpeak is a web app that watches someone signing Indian Sign Language through a webcam and shows the recognised letters and words as text and speech, live. All the vision and the models run in the browser, so video never leaves the device. It also has a tool to collect consented landmark data and train models, and an LLM that turns sign glosses into a natural sentence. It is a recognition aid, not an interpreter.

**Q2. What problem does it solve and for whom?**
Hearing people mostly cannot sign and interpreters are not always available, so short everyday exchanges are hard. SignSpeak helps a Deaf signer get simple messages across, helps learners practise, and gives the project a way to build the ISL dataset that is currently scarce. It targets short messages and learning, not full conversations.

**Q3. What did you personally build, and what did you use tools for?**
I designed the architecture and the contracts between the pieces (feature pipeline, API, decision logic) and directed the build using a Claude Code team: a senior developer role plus backend, frontend, ML, LLM and QA specialists with persistent memory. I reviewed outputs, ran the tests and handled the integration problems. Be ready to explain any file; that is why these docs exist.

**Q4. What is the architecture at a high level?**
React front end captures the webcam and runs MediaPipe, converts landmarks to features and runs a small MLP in JavaScript, then decision logic and a sentence builder. FastAPI stores contributed landmark samples, trains models with scikit-learn, serves model weights as JSON, and proxies LLM calls. MongoDB holds samples, models, settings and chat memory.

**Q5. Why did you build it as a web app and not a mobile app?**
A browser app needs no install, works on laptops and phones, and MediaPipe Tasks Vision runs in the browser with GPU acceleration. It also makes the privacy story simple: the camera stream stays in the page. A PWA would be the next step for installability and offline use.

**Q6. Is it accurate? How do you know?**
Honestly: no real ISL model has been trained yet, so I do not claim a real-world accuracy. The pipeline is tested with synthetic data, which proves the code, not the accuracy. Real accuracy will come from signer-independent evaluation (train and test on different people) on recorded data, and the app stores which split type produced each metric.

**Q7. What makes this different from existing sign recognition demos?**
Three things: it targets ISL where open tools are rare; it includes the full data loop (consented recording, review queue, one-click training, versioned models); and it is honest by design (demo labels, split type shown, framing text). Many demos show a single high number on a random split.

**Q8. Walk me through a demo.**
Camera setup checks go green; Contribute: consent, record a few takes of A, B, C and "nothing", train Model A; Fingerspell: spell "CAB" with the hold ring, press Speak; Word signs: sign "hello good", press Make English (AI); Conversation: type a reply shown large; Practice: score and streak; Assistant: ask how to sign "thank you" and show the memory panel.

---

## Topic 2 - React and frontend

**Q9. What are the main React hooks you used and for what?**
`useState` for UI state, `useEffect` for the camera stream and the animation loop with cleanup, `useRef` for per-frame mutable data, `useCallback` and `useMemo` to keep stable function and value identities, and `useContext` for settings. Custom hooks (`useLandmarker`, `useModels`, `useSpellRecognizer`, `useWordRecognizer`, `useSentence`, `useSpeak`) package the logic so pages stay small.

**Q10. Why use refs instead of state inside the camera loop?**
The loop runs about 30 times a second. Calling `setState` that often would re-render the page every frame and could also give the loop stale values. Refs hold mutable values without re-rendering; I call `setState` only when something visible changes (current letter, progress, segmenter state).

**Q11. What is the "latest ref" pattern you used?**
I store the callback in a ref (`onFrameRef.current = onFrame`) and the loop calls `onFrameRef.current`. This lets the page pass a new function on every render without tearing down and restarting the requestAnimationFrame loop. The same is done for settings and the paused flag.

**Q12. How do you clean up the camera and the loop properly?**
Each effect returns a cleanup function: stop all tracks of the media stream and set a cancelled flag in case permission resolves late, and call `cancelAnimationFrame` for the loop. Without this the camera light stays on and loops pile up when navigating between pages.

**Q13. How is global state managed?**
A single `SettingsContext` holds user settings (dominant hand, mode, TTS, accessibility), persisted to `localStorage` and exposing derived thresholds from the chosen mode. Everything else is local to a page or hook. For an app this size, Context is enough; I would add a store only if many distant components needed shared fast-changing state.

**Q14. Context re-renders every consumer when the value changes. How did you limit that?**
The provider memoises its value with `useMemo` keyed on settings, and settings change rarely. High-frequency data (frames, probabilities) is never put in context, only in refs and local state.

**Q15. How does routing work?**
React Router v6 with a layout route: a `Layout` component renders the navigation and an outlet, and nine child routes map to pages; an unknown path falls back to Home. Vite proxies `/api` to the FastAPI server, so the front end uses relative URLs in development.

**Q16. Why Tailwind?**
Utility classes let me build a responsive, high-contrast, large-text-capable UI quickly without writing a stylesheet per component. High contrast and large text are toggled by adding a class on the root element, which the styles respond to.

**Q17. How do you handle failure states (no camera, backend down)?**
The camera component maps error names to messages (permission denied, no camera, insecure context). The API wrapper converts network failure into "Backend not reachable. Is the FastAPI server running on port 8010?" and extracts `detail` from FastAPI errors. Model loading shows status: loading, ready, none, offline (cached) or error.

**Q18. How does the app work offline today?**
Partly. Model weights are cached in `localStorage`, so recognition works if the page is already loaded; the contribution queue stores samples locally when upload fails. But there is no service worker and MediaPipe wasm and model files come from a CDN, so a cold start offline fails. Fixing that is the PWA step.

**Q19. Why localStorage and not IndexedDB, and what are the risks?**
It was the quickest option for settings and cached models. Risks: roughly 5 MB limit (a large word model could exceed it), synchronous API, strings only. The helper functions wrap every call in try/catch so private windows or full storage degrade gracefully. IndexedDB is the planned replacement.

**Q20. How would you test the front end more thoroughly?**
Currently vitest covers the pure logic (features, committer, segmenter, sentence rules). I would add React Testing Library for components with mocked hooks and Playwright for end-to-end flows using a fake camera (Chrome's fake video capture flag) feeding recorded landmarks.

---

## Topic 3 - Computer vision and MediaPipe

**Q21. What is MediaPipe and what does it give you here?**
Google's on-device ML framework. I use Tasks Vision in the browser: GestureRecognizer returns 21 3D landmarks per hand for up to two hands, handedness and a few built-in gestures; PoseLandmarker (lite) returns body landmarks of which I keep seven (nose, shoulders, elbows, wrists). Models run via WebAssembly with a WebGL GPU delegate.

**Q22. What is a landmark and why use landmarks instead of raw video?**
A landmark is a normalised (x, y, z) coordinate of a body or hand keypoint. Using them means the classifier input is a few hundred numbers instead of pixels, which is tiny, fast, largely independent of background, skin tone and clothing, and safer for privacy because no image is stored.

**Q23. What are normalised coordinates?**
MediaPipe returns x and y between 0 and 1 relative to the image width and height, and z as relative depth with the wrist as origin. They depend on where the person stands and how big they appear, which is why I re-normalise before classifying.

**Q24. Explain the handedness and mirroring problem.**
MediaPipe assumes a mirrored selfie image and labels hands accordingly. I feed the raw, unmirrored camera image, so its label "Left" actually means the signer's right hand. `toFrame` swaps accordingly. The preview is mirrored only visually with CSS. For left-handed signers I mirror x and swap hands and pose points so the dominant hand is always `r`; mirroring twice returns the original, which a test checks.

**Q25. Why mirror left-handed signers instead of training a separate model?**
It halves the data need and keeps one model. A left-handed signer's signs are mirror images of a right-handed signer's, so reflecting the landmarks maps them into the same space. Caveat: some signs use the non-dominant hand differently, so mirrored data is an approximation and should be validated.

**Q26. GPU delegate versus CPU delegate?**
The GPU delegate runs the model in WebGL and is much faster, but can fail on some drivers or browsers. The loader tries GPU first and falls back to CPU, and if the pose model fails entirely it continues in hands-only mode. CPU is slower but more compatible.

**Q27. How do you keep the frame rate acceptable?**
Hand landmarks every frame (needed for motion), pose every second frame (shoulders move slowly) with the last pose reused, Model A prediction every second frame, small input sizes and a configurable camera resolution (default 640x480). The page shows FPS in the debug panel. I only run MediaPipe when the video has a new frame (`currentTime` changed).

**Q28. MediaPipe needs strictly increasing timestamps in video mode. How is that handled?**
The loop uses `performance.now()` and, if a timestamp is not greater than the previous, bumps it by 1 ms. Without that, MediaPipe throws errors on duplicate timestamps.

**Q29. What can go wrong with landmarks in the real world, and what do you do about it?**
Occlusion when one hand covers the other, motion blur, low light, hands leaving the frame, and wrong handedness labels. Mitigations: Setup page checks (framing guide, light check, raise-both-hands test), presence flags in the features so missing hands are explicit zeros, smoothing over several frames, the hold-to-commit rule, and a review queue for low-confidence training samples. Facial expression is not captured at all, which is a real limitation for ISL.
