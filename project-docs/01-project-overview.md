# 01 - Project Overview

## 1. What SignSpeak is

SignSpeak is a web application that watches a person signing Indian Sign Language (ISL) through an ordinary webcam
and turns the recognised signs into text and speech, in real time, inside the browser. It recognises two things:

- **Fingerspelling:** letters A-Z and digits 0-9, one hand shape at a time.
- **Isolated word signs:** short vocabulary signs such as "water" or "thank you", which involve movement over about a second.

An LLM then helps in two places: it rewrites a string of ISL glosses (for example `WHERE TOILET`) into a natural
English or Hindi sentence, and it powers a learning assistant that remembers the user across chats.

## 2. The problem

Most hearing people do not know a sign language, and most Deaf people cannot rely on interpreters being available.
Existing sign recognition research is mostly American Sign Language (ASL) and mostly lab-grade; India has far less
open ISL data and tooling. A cheap, camera-only tool that works on a laptop or phone browser, needs no install, and
keeps video private, can help for short everyday exchanges and for learning.

## 3. Users

| User | What they do in SignSpeak |
|---|---|
| Deaf or hard-of-hearing signer | Signs to the camera; the app shows text and speaks it for a hearing person |
| Hearing person talking to a signer | Uses Conversation mode: types or dictates a reply that is shown in large text |
| ISL learner / student | Uses Practice (countdown, score, streak) and the AI assistant ("How do I sign this?") |
| Data contributor / signer helping the project | Uses Contribute: consents, records landmark samples, reviews and trains |
| Developer / evaluator | Uses Settings to switch the LLM provider and the debug panel (key `D`) |

## 4. Honest framing (say this up front)

Sign languages are full languages with their own grammar, facial expression and use of space. SignSpeak v1 is a
**recognition aid** for short, simple messages and for learning. It is **not an interpreter** and must not be used
for medical, legal or emergency communication. This text appears in the app UI and the README.

Current status, also stated honestly:

- The whole pipeline is built and runs: capture, features, training, serving, decision logic, UI, backend, LLM.
- **No real ISL model has been trained yet.** That requires recorded samples from real signers. Until then the Word signs page
  falls back to MediaPipe's built-in demo gestures (open palm = "hello", thumbs up = "good"), clearly labelled "demo, not ISL".
- Automated tests use synthetic landmark data. They prove the plumbing is correct (feature parity, training, export, serving),
  not that real-world accuracy is high.

## 5. Features per page

| Page (route) | What it does |
|---|---|
| Home (`/`) | Honest framing, cards for each mode, English/Hindi interface |
| Camera setup (`/setup`) | Camera picker, resolution, mirror toggle, framing guide, light check, dominant-hand choice, "raise both hands" test |
| Fingerspell (`/spell`) | Shows the current letter and a confidence ring; hold the sign about 0.5 s to commit it; repeating a letter needs a release in between; dictionary suggestions; Speak button |
| Word signs (`/signs`) | Segmenter shows Ready / Signing / Thinking; confidence 0.75 or more adds the word automatically; 0.45 to 0.75 shows a top-3 chooser; sentence chips you can remove; speak, copy, and **Make English (AI)** |
| Conversation (`/talk`) | Split screen: the signer's words or spelling on one side, the hearing person's typed or dictated reply on the other, large text, flip for phones |
| Practice (`/practice`) | Letter, digit and topic sets; 3-2-1 countdown; session score and streak; per-sign progress stored in MongoDB; "How do I sign this?" via the LLM |
| Contribute and train (`/contribute`) | Consent screen (DPDP-aware), anonymous contributor ID, guided recording of landmarks (never video), skeleton playback to check a take, offline queue, one-click training, model versions with metrics, review queue, dataset stats, delete-my-data |
| AI assistant (`/assistant`) | Chat about ISL and the app; saved chats with rolling summaries; long-term memory of the user that can be viewed, added to and deleted |
| Settings (`/settings`) | LLM provider switch (NVIDIA / Ollama / vLLM) with base URL, model, key, temperature, max tokens, model list, test connection; confidence mode (fast / balanced / careful); overlay and pose toggles; TTS voice and rate; high contrast; large text; debug panel |

## 6. Tech stack and why each choice

| Layer | Choice | Why |
|---|---|---|
| Frontend | React 18 + Vite + Tailwind CSS + React Router | Fast dev loop, component model suits a camera app with many pages, utility CSS gives accessible high-contrast/large-text variants cheaply |
| Hand and body landmarks | MediaPipe Tasks Vision (GestureRecognizer for two hands, PoseLandmarker lite for upper body) | Runs in the browser on GPU (CPU fallback), 21 points per hand, no server, no video upload; GestureRecognizer also gives the built-in gestures used for the demo mode |
| Models | scikit-learn `MLPClassifier`, exported to JSON, forward pass written in about 50 lines of JavaScript | Small (a few hundred KB to a few MB), no TF.js download or converter risk, works offline once cached, predicts in well under 1 ms |
| Backend | FastAPI (async) + Pydantic + motor | Automatic validation and OpenAPI docs, async I/O for the database and LLM calls, easy to run training in a worker thread |
| Database | MongoDB | Samples and model weights are nested, variable-shaped JSON; chat and memory documents are naturally document-shaped; no migrations while the schema is still changing |
| LLM | One OpenAI-compatible client for NVIDIA NIM, Ollama and vLLM | All three expose `/v1/chat/completions`, so switching provider is a settings change, not a code change |
| Speech | Web Speech API (TTS and speech-to-text) | Built into Chrome/Edge, free, on-device or browser-provided, no extra service |
| Tests | pytest, vitest, a live smoke script | Cover the Python/JS feature parity contract, trainer, decision logic and the full API round trip |

### Where the build differs from the requirements document

The requirements document is a more ambitious plan. The delivered build made deliberate, smaller choices.

| Requirements document | What was built | Why |
|---|---|---|
| TensorFlow/Keras, export to TF.js | scikit-learn MLP, weights exported as JSON, custom JS forward pass | Removes the TF.js dependency and converter incompatibilities; tiny and fast; one day of delivery time. Trade-off: no convolutions or attention |
| Word model: 1D-CNN + Transformer over 30-60 frames | MLP on 16 resampled frames x 134 features plus wrist velocities (2,234 inputs) | Same reason; resampling to a fixed 16 frames turns a sequence problem into a vector problem an MLP can handle. Expected to be weaker on long or subtle signs |
| Inference in a Web Worker | Inference on the main thread | The forward pass is under 1 ms, so it does not block rendering; the Worker was deferred, not rejected |
| PWA with service worker, full offline | Not done yet. Model weights are cached in `localStorage`, so recognition can continue offline after first load, but MediaPipe wasm and `.task` files still load from a CDN | Time. Next step is a service worker plus self-hosted MediaPipe assets |
| IndexedDB (Dexie) for settings, scores and the upload queue | `localStorage` with safe wrappers | Simpler for v1. Limit is about 5 MB; IndexedDB is the planned upgrade |
| PostgreSQL + object storage | MongoDB only (model weights stored inside model documents) | Flexible schema for nested samples; one datastore to run locally |
| JWT reviewer accounts, per-device upload tokens with rate limits | A contributor token is generated but not yet enforced; endpoints are unauthenticated | Time. Fine for a local demo, not for public deployment (see limitations) |

## 7. Architecture

```
 BROWSER (React 18 + Vite + Tailwind, :5173)
 +--------------------------------------------------------------------+
 |  webcam                                                            |
 |    |  getUserMedia (video never leaves the page)                   |
 |    v                                                               |
 |  MediaPipe GestureRecognizer (2 hands) + PoseLandmarker (7 points) |
 |    |  GPU delegate, CPU fallback                                   |
 |    v                                                               |
 |  toFrame(): canonical frame { l, r, p }  (dominant hand = "r")     |
 |    |                                                               |
 |    +--> features.js ----> MLP forward pass (weights JSON)          |
 |                               |                                    |
 |        LetterCommitter  <-----+-----> Segmenter + decideWord       |
 |             |                                  |                   |
 |             +----------> sentence builder <----+                   |
 |                              |                                     |
 |                  Web Speech TTS / speech-to-text                   |
 +-------------------------|------------------------------------------+
                           | JSON over /api (landmarks only, with consent)
                           v
 FASTAPI (:8010, /api)                                MONGODB (db signspeak)
   contributors, samples, review, stats   ------->    contributors, samples
   models/train (sklearn, in a thread)    ------->    models (weights JSON, versioned)
   models/latest, models/{id}             <-------
   llm/settings, test, models, gloss      ------->    settings (_id "llm")
   conversations, memories, chat/quick    ------->    conversations, messages, memories
   practice                               ------->    practice
          |
          +--> NVIDIA NIM | Ollama | vLLM  (OpenAI-compatible /v1/chat/completions)
```

Ports: frontend 5173, backend 8010 (Vite proxies `/api` to it), MongoDB 27017, Ollama 11434, vLLM 8000.

## 8. Data flow 1: a fingerspelled letter

1. The camera frame is passed to MediaPipe every animation frame; hands are detected every frame, pose every second frame.
2. `toFrame` builds a canonical frame. MediaPipe labels handedness assuming a mirrored image but we feed the raw image, so its "Left" is
   the signer's right hand. Left-handed signers are mirrored (x flipped, hands and pose points swapped) so the dominant hand is always `r`.
3. `staticFeatures` produces 151 numbers: for each hand, 63 wrist-centred and hand-size-scaled coordinates, 10 fingertip distances and a presence flag
   (74 each), plus a 3-number vector between the two wrists scaled by shoulder width.
4. Every second frame, the Model A MLP gives a probability for each letter and `nothing`.
5. `LetterCommitter` averages the last 8 probability vectors, requires the top class to be at least the threshold (0.8 balanced) and the hand to be still,
   and fills a progress ring over 500 ms. At 100 percent the letter is committed once. The same letter again needs a release (hand drop, other class or movement).
6. The letter is appended to the word, dictionary suggestions appear, and Speak uses Web Speech TTS.

## 9. Data flow 2: a word sign

1. Same capture and canonical frame as above.
2. Every frame is pushed into the `Segmenter`, a small state machine: idle, signing, end. It starts when hands are raised and moving
   (motion above 0.025, shoulder-width units) for 5 frames, and ends after 8 still frames, when the hands drop, or at 90 frames. Segments shorter than 10 frames are discarded.
   A short pre-roll keeps the start of the sign.
3. The segment (a list of frames) goes to `dynamicFeatures`: each frame becomes 134 numbers (per hand: wrist position relative to the shoulder centre and scaled by shoulder width,
   63 hand-local coordinates, presence flag), then the sequence is linearly resampled to exactly 16 frames (2,144 numbers) and 15 x 6 wrist-velocity differences are appended: 2,234 in total.
4. The Model B MLP outputs probabilities. `decideWord`: top class `nothing` or below 0.45 is ignored; 0.75 or more is added automatically; in between, a top-3 chooser lets the user tap the right word.
5. A sliding-window backup runs about every 0.5 s on the last 32 frames for signers who never pause clearly, and needs a stricter 0.85 to auto-add.
6. Words become sentence chips. The sentence builder capitalises, merges immediate repeats and adds a question mark if a question word is present.
   **Make English (AI)** sends the glosses to `/api/llm/gloss`; the user confirms the result before speaking it.

If no word model exists, step 3-4 are replaced by the demo path: MediaPipe's built-in gesture must be held about 600 ms.

## 10. Privacy design

- Camera frames are processed in the browser. There is no code path that uploads video or images.
- Uploads contain landmark coordinates only (rounded to 5 decimals), after explicit consent, under an anonymous contributor ID (`c_` plus random hex).
- Under-18 contributors need guardian consent; the backend rejects registration otherwise (DPDP Act 2023 awareness).
- "My data" lets a contributor delete the contributor record and all their samples.
- LLM API keys are kept server-side; the settings API returns only a masked form. The NVIDIA key is read from `backend/.env`, never printed or committed.
- Chat text and glosses are sent to the chosen LLM provider. With Ollama or vLLM that can stay local; with NVIDIA it goes to the cloud. This is stated as a trade-off, not hidden.

## 11. Limitations (be upfront)

- No real ISL model yet; accuracy is unknown until real signers are recorded. Target: at least 20 signers, ideally Deaf ISL users, using ISLRTC reference forms.
- MLPs on landmarks cannot see facial expression or fine finger contact, and word signs are treated as isolated; no continuous signing or ISL grammar.
- Many signs differ by region; one dictionary form is a simplification.
- Lighting, camera angle, occlusion of one hand by the other and distance all degrade MediaPipe landmarks.
- Model weights are stored inside Mongo documents (16 MB document limit) and cached in `localStorage` (about 5 MB); larger vocabularies need GridFS/object storage and IndexedDB.
- MediaPipe wasm and model files come from a CDN, so the very first load needs internet; there is no service worker yet.
- No authentication on API endpoints; the LLM API key, if typed into Settings, is stored in MongoDB in plain form. Acceptable for a local demo, not for a public deployment.
- Chat-memory upkeep runs as background tasks inside the web process with no retry queue.
- Browser support: Chrome or Edge (Web Speech, WebGL delegate).
