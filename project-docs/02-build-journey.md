# 02 - Build Journey

How SignSpeak went from a requirements document to a running system, phase by phase, with the problems met and how each was solved.
The initial build was done over roughly two days (2026-11-29 and 2026-11-30) for a next-day submission, so scope decisions were driven by time.

## Phase 0 - Requirement analysis

**Input:** `SignSpeak — Complete Project Document.md` (about 577 lines): problem, users, requirements table, architecture, model specs, data collection plan, UI screens, risks, a week-by-week plan.

**What I extracted:**
- Core promise: recognise ISL fingerspelling and word signs from a webcam, entirely on the user's device, with honest framing.
- Must-haves for an MVP: camera capture, landmarks, fingerspelling, word signs with a segmenter and confidence policy, sentence builder, speech, consent-based data collection, review queue.
- Differentiators worth keeping: a contribution and training tool (data is the real bottleneck for ISL), LLM gloss-to-sentence, and an assistant with memory.

**Triage for a one-day build.** The document assumed weeks. I kept the user-visible behaviour and the data/contract design, and replaced heavy infrastructure with simpler equivalents
(see the difference table in `01-project-overview.md`): scikit-learn instead of TF.js, MongoDB instead of PostgreSQL plus object storage, `localStorage` instead of IndexedDB,
main-thread inference instead of a Worker, no PWA yet. Each was a conscious trade, recorded in `.claude/memory/PROJECT_MEMORY.md`.

## Phase 1 - Design decisions

| Decision | Reasoning |
|---|---|
| Everything vision-related runs in the browser | Privacy (video never leaves), no GPU server cost, low latency |
| One shared feature pipeline in Python and JavaScript, `features_version f1` | Training happens in Python, inference in the browser; if they disagree the model silently fails. Parity is enforced by a shared fixture test |
| Two models: static (per frame) and dynamic (per segment) | Fingerspelling is a pose; word signs are motion. Different inputs, different decision logic |
| Canonical frame `{l, r, p}` with the dominant hand always `r` | Left-handed signers are mirrored at capture, so one model serves both |
| Hand-local normalisation (wrist-centred, scaled by wrist-to-middle-knuckle length) and body-local normalisation (shoulder centre and width) | Position and size invariance, so the model learns the sign and not where the person stands |
| Weights as JSON, forward pass in plain JS | No converter, no heavy library, easy to cache and to inspect |
| LLM behind one OpenAI-compatible client with settings in MongoDB | Provider is switchable at runtime from the UI |
| Honest framing built into UI text, review queue, and "demo, not ISL" labels | Overclaiming is the main ethical risk of this kind of project |

## Phase 2 - Backend (FastAPI and MongoDB)

Built first so the frontend could be developed against a real contract.

- **Structure:** `app/main.py` (lifespan creates indexes, CORS, routers under `/api`, health endpoint), `config.py` (pydantic-settings, reads `.env`, provider presets),
  `db.py` (motor client, indexes, `oid()` and `clean()` helpers), `schemas.py` (Pydantic request models), five routers.
- **Data collection:** register contributor (rejects under-18 without guardian consent), batch sample upload (up to 50 samples, up to 400 frames each),
  review queue policy (low confidence under 0.6 plus a random 10 percent), review patch, stats aggregations, delete-my-data.
- **Models:** `POST /models/train` runs sklearn in `asyncio.to_thread` under a per-kind lock (409 if already training), versions models, stores metrics and weights;
  `/models/latest` returns a manifest without weights so the client can compare ids cheaply.
- **Problem:** Mongo returns `ObjectId`, which is not JSON serialisable, and contributors use string ids while everything else uses ObjectId.
  **Solution:** a `clean()` helper that converts ObjectIds and renames `_id` to `id`, and `oid()` that turns malformed ids into HTTP 400 instead of a 500.

## Phase 3 - ML pipeline

- `features.py`: static features (151), per-frame body features (134), resampling to 16 frames, dynamic features (2,234), augmentation (rotation of plus or minus 15 degrees, scale 0.9-1.1, coordinate jitter, time-warp 0.8-1.2x with random frame drops).
- `trainer.py`: builds datasets (up to 12 frames per static sample, 3 augmented copies; dynamic gets 4 augmented copies), `StandardScaler`, `MLPClassifier`
  (static 256-128, dynamic 128), signer-independent evaluation via `GroupShuffleSplit` when at least 3 contributors exist, otherwise a labelled random split or none,
  metrics (top-1, top-3, per-class, top confused pairs), then a final model fitted on all data and exported as JSON.
- **Problem:** with only two classes scikit-learn's MLP uses one logistic output instead of softmax, which the JS forward pass did not handle.
  **Solution:** the exporter writes `out_activation`, and `mlp.js` handles `logistic` by returning `[1-p, p]`. A pytest checks that binary models export `logistic`.
- **Problem:** evaluation can easily be misleading (same signer in train and test).
  **Solution:** the split type is stored with the metrics and shown in the UI; random-split numbers are explicitly labelled "not a headline number".

## Phase 4 - Frontend

- App shell with routes and a settings context persisted to `localStorage`; nine pages (Home, Setup, Spell, Signs, Talk, Practice, Contribute, Assistant, Settings).
- `CameraView` owns the stream and a `requestAnimationFrame` loop; it calls MediaPipe, builds the canonical frame, draws the skeleton overlay and hands each frame to the page through a ref'd callback,
  so recognition state changes do not restart the loop.
- `useLandmarker` loads MediaPipe once (module-level promise), tries the GPU delegate and falls back to CPU, and continues hands-only if the pose model fails.
- `useModels` fetches the latest manifest, downloads weights only when the id changed, and caches them in `localStorage` for offline use.
- `useSpellRecognizer` and `useWordRecognizer` wrap the decision logic (smoothing, hold-to-commit, segmenter, confidence policy) in refs, with React state only for what the UI shows.
- **Problem:** handedness. MediaPipe reports "Left" for what the signer sees as their right hand when the image is not mirrored.
  **Solution:** feed the raw image, and treat "Left" as the signer's right in `toFrame`; mirror only for the CSS display and for left-handed signers' features.
- **Problem:** the camera loop must not re-render React 30 times a second.
  **Solution:** per-frame data stays in refs; `setState` is called only when the displayed value changes (state transitions, current letter and progress).
- **Contribute page:** consent, countdown, recording of landmarks only, skeleton playback to validate a take, auto-accept for good takes (more than 60 percent of frames with hands), offline queue, train buttons, model table with metrics, review queue, stats, delete-my-data.
- **Accessibility:** large text and high contrast switches, visual-first feedback (confidence ring, state badges), vibration on commit where available, keyboard shortcut for the debug panel.

## Phase 5 - LLM integration

One client (`services/llm.py`) speaks the OpenAI chat-completions protocol, so NVIDIA NIM, Ollama and vLLM differ only in base URL, model name and key. Settings live in the Mongo `settings` collection with `_id "llm"`; the settings API masks keys.

**Problems and fixes, in the order they appeared:**

1. **Retired model (HTTP 410).** The first default NVIDIA model, `meta/llama-3.3-70b-instruct`, was retired on 2026-08-26 and returned 410 Gone.
   *Fix:* a model-list endpoint (`/llm/models`) and a search button in Settings so any currently available model can be picked; default changed to `nvidia/nemotron-3.5-lightning-30b-a3b`.
2. **Reasoning model returns empty content.** Nemotron "thinks" first and spends the token budget before answering, so short `max_tokens` values (for example 100 for a title) produced empty text.
   *Fix:* the provider's configured `max_tokens` is a floor for every call (`max(provider value, requested)`), and if content is empty but a reasoning field exists, the API returns a clear 502 telling the user to raise Max tokens or choose a non-reasoning model.
3. **`<think>` blocks in the answer.** Some reasoning models (Qwen, DeepSeek, Nemotron) put their chain of thought in the reply.
   *Fix:* `strip_thinking` removes complete `<think>...</think>` blocks and also handles a missing opening tag.
4. **Provider unreachable or erroring.** Network errors and 4xx/5xx from the provider are converted into HTTP 502 with a readable message instead of crashing the request.
5. **Keys.** The NVIDIA key is read from `backend/.env` when none is stored; stored keys are never returned, only masked.

**Gloss to sentence:** a system prompt tells the model that ISL often uses subject-object-verb order, question words at the end and time signs for tense, and to add no information. The user always confirms the rewrite before it is spoken.

## Phase 6 - Chat memory

Three layers, all in MongoDB (`services/memory.py`):

| Layer | Storage | Behaviour |
|---|---|---|
| Short-term | `messages` | The last 12 messages of the conversation are sent to the model each turn |
| Rolling summary | `conversations.summary` | When a chat grows beyond 12 messages, every 10 messages the older part is summarised in under 150 words and injected into the system prompt |
| Long-term | `memories` | After each exchange the LLM extracts up to 5 durable facts (name, role, dominant hand, goals, signs struggled with); new ones are saved and the 25 most recent are injected into every new conversation. Users can view, add and delete them |

Memory upkeep, summaries and auto-titling run as FastAPI `BackgroundTasks` after the response is sent, wrapped in try/except so a memory failure never breaks chat.
If the main LLM call fails, the user message just saved is removed so the history stays consistent.

## Phase 7 - Testing

- **Python (pytest, 8 tests):** feature dimensions with and without hands or pose, **parity fixture**, scale invariance, signer-independent training for both kinds, binary model exports logistic, needs two labels, rejected samples are ignored.
- **JavaScript (vitest, 9 tests):** the same fixture reproduced by `features.js` (static, static without pose, dynamic, dimensions), mirror applied twice is identity, letter committer (commit once while held, repeat needs release), confidence policy, sentence rules, segmenter emits one segment for move-then-pause.
- **Parity fixture idea:** Python generates `docs/fixtures/features_fixture.json` (inputs and expected outputs) once; both languages must reproduce it within 1e-4. Any change to the features means deleting the fixture, regenerating it with pytest and re-running vitest.
- **Live smoke test (`backend/tests/smoke_e2e.py`):** against a running backend it registers three throwaway contributors, uploads synthetic samples, trains both models, fetches weights, runs a chat turn, then deletes everything it created.
- **Bug caught by the smoke test:** the backend lowercased all labels, so fingerspelling letters `A`, `B` were stored as `a`, `b`, which would not match the UI's uppercase expectations. *Fix:* `norm_label` keeps single-character static labels uppercase and lowercases word signs; documented as a project convention.
- **Honest note:** synthetic data makes trainer tests pass easily (accuracy of 0.9 or more is asserted), so these tests validate code paths, not real accuracy.

## Phase 8 - Claude Code agent team and memory

The project was built with a Claude Code setup that mirrors a small engineering team:

| Agent | Owns |
|---|---|
| Senior developer (main session) | Architecture, task splitting, reviewing what specialists return |
| backend-specialist | FastAPI, MongoDB, schemas, trainer endpoints |
| frontend-specialist | React pages, hooks, Tailwind, accessibility |
| ml-specialist | Capture, `features.py` and `features.js` parity, trainer, segmenter, smoothing |
| llm-specialist | Provider client, prompts, chat memory |
| qa-specialist | pytest, vitest, smoke test, verification before "done" |

Rules in `CLAUDE.md`: any change to the features must touch both files and regenerate the fixture; QA runs the whole suite after every feature; sub-agents cannot spawn sub-agents.
**Memory** keeps context between sessions: `.claude/memory/PROJECT_MEMORY.md` (decisions, status, gotchas), `.claude/memory/CHAT_LOG.md` (dated session entries) and one `MEMORY.md` per agent under `.claude/agent-memory/`.

## Current status (2026-11-30)

- Backend on :8010, frontend on :5173, MongoDB local; pytest 8 of 8, vitest 9 of 9, live smoke test passes.
- All nine pages are working. The Word signs page runs in demo mode until a word model is trained.
- No real ISL data collected yet; therefore no real accuracy figures.

## Next steps

1. Record real ISL data from many signers (the Contribute page is built for this), ideally Deaf signers using ISLRTC reference forms, then train and report signer-independent top-1 and top-3.
2. PWA: service worker, self-hosted MediaPipe wasm and `.task` files so first load needs no CDN.
3. IndexedDB for the upload queue and model cache; GridFS or object storage for larger model weights.
4. Authentication: reviewer accounts (JWT), enforce the contributor token, rate limits, encrypt or avoid storing LLM keys in the database.
5. Move inference to a Web Worker if larger models are used; evaluate a 1D-CNN or GRU for word signs against the MLP.
6. Playwright UI tests, personal calibration, Hindi output, larger vocabulary, continuous signing.
