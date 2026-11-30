# 04 - Quick Revision (one page)

## 60-second pitch

"SignSpeak is a web app that recognises Indian Sign Language from a webcam and shows it as text and speech in real time. MediaPipe extracts hand and upper-body landmarks in the browser, so video never leaves the device. Small neural networks, trained on those landmarks and run in JavaScript, recognise fingerspelling A to Z and 0 to 9 and isolated word signs. A hold-to-commit rule and a motion segmenter turn noisy predictions into stable text, and an LLM can rewrite sign glosses into a natural sentence. The same app lets consenting contributors record landmark data, review it and train new model versions with one click, because ISL data is the real bottleneck. The stack is React, FastAPI and MongoDB, with an LLM layer that switches between NVIDIA, Ollama and vLLM. It is a recognition aid, not an interpreter, and I am upfront that real accuracy needs data from real signers, which is the next step."

## Key numbers

| Item | Value |
|---|---|
| Static (fingerspelling) features | **151** per frame = 2 x (63 + 10 + 1) + 3 |
| Per-frame word features | **134** = 2 x (3 + 63 + 1) |
| Word-sign input | **2,234** = 16 x 134 + 15 x 6 |
| Sequence length T | **16** frames (linear resampling) |
| Features version | `f1` |
| Hand landmarks / pose points kept | 21 per hand / 7 (nose, shoulders, elbows, wrists) |
| Model A (letters) | MLP 256-128, alpha 1e-3, augmentation x3 |
| Model B (words) | MLP 128, alpha 1e-2, augmentation x4 (with time-warp) |
| Max iterations / seed | 400 / 42 |
| Auto-add word threshold | **0.75** (balanced); suggest range 0.45 to 0.75 |
| Letter threshold / hold | 0.8 / **500 ms** (balanced) |
| Modes | fast 0.7 / 350 ms; balanced 0.8 / 500 ms; careful 0.9 / 750 ms |
| Letter smoothing window | last 8 predictions |
| Segmenter | motion 0.025, start 5 frames, end 8 still frames, min 10, max 90 frames |
| Review policy | confidence under 0.6, plus random 10 percent |
| Signer-independent split | needs 3 or more contributors, 25 percent test |
| Chat memory | last 12 messages, summary every 10, 25 memories in prompt, max 5 new facts per turn |
| Demo gesture hold | 600 ms |
| Upload limits | 50 samples per batch, 400 frames per sample |
| Tests | pytest 8, vitest 9, plus live smoke test |
| Ports | frontend **5173**, backend **8010** (`/api`, docs at `/docs`), MongoDB 27017, Ollama 11434, vLLM 8000 |
| Database | `signspeak` |
| Collections | contributors, samples, models, settings, conversations, messages, memories, practice |
| Pages | Home, Setup, Spell, Signs, Talk, Practice, Contribute, Assistant, Settings (9) |
| Default LLM | NVIDIA `nvidia/nemotron-3.5-lightning-30b-a3b` (previous model retired, HTTP 410, on 2026-08-26) |

## Pipeline in one line

webcam, MediaPipe landmarks, canonical frame (dominant hand = `r`), features, MLP forward pass, smoothing and decision logic, sentence builder, text and speech; backend only for data, training, models, LLM.

## Differences from the requirements document (say them yourself)

| Planned | Built | Reason |
|---|---|---|
| TF.js, CNN + Transformer | scikit-learn MLP, JSON weights, JS forward pass | Simplicity, small size, no converter risk, time |
| Web Worker inference | Main thread | Forward pass under 1 ms; deferred |
| PWA, service worker | Not yet (model cached in localStorage) | Time; MediaPipe assets still on CDN |
| IndexedDB | localStorage | Simplicity; 5 MB limit |
| PostgreSQL + object storage | MongoDB only | Flexible nested documents, one datastore |
| JWT, upload tokens | Not enforced | Time; local demo only |

## Glossary

| Term | Meaning |
|---|---|
| ISL | Indian Sign Language |
| ISLRTC | Indian Sign Language Research and Training Centre; source of reference dictionary |
| Fingerspelling | Spelling words letter by letter with hand shapes |
| Gloss | Written label for a sign, such as `WHERE TOILET`, not a grammatical sentence |
| Landmark | Normalised (x, y, z) keypoint of a hand or body joint |
| MediaPipe | Google's on-device vision framework; Tasks Vision runs in the browser |
| Delegate (GPU / CPU) | Where MediaPipe runs the model; GPU via WebGL, CPU as fallback |
| Handedness | Whether a detected hand is left or right; mirrored in MediaPipe's convention |
| Canonical frame | `{l, r, p}` record with the dominant hand always `r` |
| Hand-local normalisation | Subtract wrist, divide by hand size |
| Body-local normalisation | Relative to shoulder centre, divided by shoulder width |
| Resampling | Interpolating a variable-length sequence to a fixed 16 frames |
| MLP | Multi-layer perceptron, a feed-forward neural network |
| Scaler | `StandardScaler`: subtract mean, divide by standard deviation |
| Softmax / logistic | Output activation for 3 or more classes / for two classes |
| Augmentation | Random rotation, scale, jitter, time-warp applied to training data |
| Signer-independent split | Train and test on different people, so no signer is in both |
| Top-1 / top-3 | Correct class is the first / among the first three predictions |
| Confusion pair | Two classes the model often mixes up |
| Hold-to-commit | A letter is typed only after being stable for about 500 ms |
| Release rule | A repeated letter needs a break before it can be typed again |
| Segmenter | State machine that cuts a continuous stream into word-sign segments |
| Feature parity | Python and JavaScript producing identical features, checked via a shared fixture |
| Review queue | Low-confidence and random samples awaiting human check |
| DPDP Act 2023 | India's data protection law; consent, erasure, guardian consent for minors |
| OpenAI-compatible | Same `/v1/chat/completions` API, used by NVIDIA NIM, Ollama, vLLM |
| Reasoning model | LLM that thinks first, consuming tokens; may emit `<think>` blocks |
| Token floor | Provider `max_tokens` used as the minimum for every call |
| Short-term / summary / long-term memory | Recent messages / rolling conversation summary / extracted user facts |
| BackgroundTasks | FastAPI feature that runs work after the response is sent |
| `to_thread` | Runs blocking code in a worker thread so the event loop is not blocked |
| `ObjectId` | MongoDB's default 12-byte document id |
| PWA | Installable web app with a service worker for offline use (planned) |

## Five lines to remember if you freeze

1. Video never leaves the browser; only landmarks, with consent.
2. One feature spec, two implementations, one shared fixture.
3. Smoothing plus hold plus segmenter plus confidence policy turn noise into text.
4. Honest status: pipeline done and tested, real ISL accuracy needs real signer data.
5. Every simplification (sklearn, localStorage, no PWA yet) was deliberate and has a named upgrade path.
