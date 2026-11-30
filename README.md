<p align="center"><img src="docs/media/banner.png" alt="SignSpeak: real-time Indian Sign Language recognition in the browser" width="100%"></p>

<p align="center"><b>Sign to a webcam. See text. Hear speech. Indian Sign Language (ISL) recognition that runs in your browser.</b></p>

<p align="center">
  <img src="https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black" alt="React 18">
  <img src="https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white" alt="Vite 5">
  <img src="https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS 3">
  <img src="https://img.shields.io/badge/MediaPipe-Tasks_Vision-0097A7?logo=google&logoColor=white" alt="MediaPipe Tasks Vision">
  <img src="https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white" alt="Python 3.11+">
  <img src="https://img.shields.io/badge/scikit--learn-MLP-F7931E?logo=scikitlearn&logoColor=white" alt="scikit-learn">
  <img src="https://img.shields.io/badge/MongoDB-motor-47A248?logo=mongodb&logoColor=white" alt="MongoDB">
  <img src="https://img.shields.io/badge/LLM-NVIDIA_NIM_|_Ollama_|_vLLM-76B900?logo=nvidia&logoColor=white" alt="LLM providers">
</p>

---

## Demo

<p align="center"><img src="docs/media/demo-preview.gif" alt="SignSpeak 9-second preview" width="100%"></p>

[![Watch the full demo](docs/media/demo-thumbnail.png)](docs/media/demo.mp4)

▶ **[Full 2-minute walkthrough (1080p MP4)](docs/media/demo.mp4)**

*The person in the video is an AI-generated, fictional person used as test webcam footage. They show the built-in demo gestures (open palm → "hello", thumbs up → "good").*

---

## Overview

SignSpeak watches a person signing in front of a webcam. It shows the recognised **Indian Sign Language (ISL)** signs as
text and speech, in real time, in the browser.

- **MediaPipe** finds hand and upper-body landmarks on your device.
- **Small neural networks**, trained on those landmarks, recognise fingerspelling (A–Z, 0–9) and isolated word signs.
- **An LLM** (NVIDIA NIM, Ollama or vLLM) rewrites ISL glosses such as `WHERE TOILET` into natural English. It also powers a
  learning assistant that remembers the user.

### The problem

Most hearing people do not know a sign language. Most Deaf people cannot count on an interpreter being there.
Most sign recognition research covers American Sign Language (ASL) and is lab-grade. India has far less open ISL data and tooling.

### The solution

A cheap, camera-only tool that runs in a laptop or phone browser. No install. Video stays private.
It helps with short everyday exchanges and with learning ISL. Anyone can add consented landmark data and train
new models from inside the app.

> **Honest framing.** Sign languages are full languages with their own grammar, facial expressions and use of space.
> SignSpeak v1 is a **sign recognition aid** for short, simple messages and learning. It is **not** an interpreter
> and must not be used for medical, legal or emergency communication.

**Current status.** The whole pipeline is built and runs: capture, features, training, serving, decision logic, UI,
backend and LLM. **No real ISL model has been trained yet.** That needs recorded samples from real signers. Until then,
Word signs uses MediaPipe's built-in gestures, clearly labelled **demo, not ISL**. Automated tests use synthetic
landmark data. They prove the plumbing works, not real-world accuracy.

---

## Key features

### Recognise

| Page | What it does |
|---|---|
| **Home** (`/`) | Honest framing, mode cards, English / Hindi interface |
| **Camera setup** (`/setup`) | Camera picker, resolution, mirror, framing guide, light check, dominant hand, "raise both hands" test |
| **Fingerspell** (`/spell`) | Letter + confidence ring. Hold about 0.5 s to commit. A repeated letter needs a release in between. Dictionary suggestions, Speak |
| **Word signs** (`/signs`) | Segmenter (Ready / Signing / Thinking). Auto-add at confidence ≥ 0.75, top-3 chooser for 0.45–0.75. Sentence chips, TTS, Copy, **Make English (AI)** |

### Communicate

| Page | What it does |
|---|---|
| **Conversation** (`/talk`) | Split screen: the signer (words or spelling) vs. the hearing person typing or using speech-to-text. Large text, flip for phones |

### Learn

| Page | What it does |
|---|---|
| **Practice** (`/practice`) | Letter / digit / topic sets, 3-2-1 countdown, score, streak, per-sign progress (MongoDB), "How do I sign this?" (AI) |
| **AI assistant** (`/assistant`) | ISL and app helper. Saved chats, rolling summaries, **long-term memory** of the user that you can view, add to and delete |

### Build the dataset

| Page | What it does |
|---|---|
| **Contribute & train** (`/contribute`) | Consent (DPDP-aware), anonymous contributor ID, guided recording (landmarks only), skeleton playback, offline queue, **one-click training**, model versions with metrics, review queue, dataset stats, delete-my-data |

### Configure

| Page | What it does |
|---|---|
| **Settings** (`/settings`) | **LLM provider switch (NVIDIA / Ollama / vLLM)**: base URL, model (with live model list), key, temperature, max tokens, test connection. Confidence mode (fast / balanced / careful), overlay, pose, TTS voice / rate, high contrast, large text, debug panel (key `D`) |

### Demo gestures (before any ISL model exists)

Word signs falls back to MediaPipe's built-in gestures so you can try the full flow right away. A gesture must be held
about 600 ms. These are labelled **demo, not ISL**.

| MediaPipe gesture | Word |
|---|---|
| Open palm | hello |
| Thumbs up | good |
| Thumbs down | bad |
| Victory | peace |
| Pointing up | wait |
| "I love you" | love |
| Closed fist | yes |

---

## How it works

```mermaid
flowchart LR
    A[Webcam] --> B["MediaPipe on device<br/>GestureRecognizer + PoseLandmarker"]
    B --> C["Canonical frame<br/>{l, r, p}"]
    C --> D["features.js<br/>(same as features.py)"]
    D --> E["MLP forward pass<br/>(weights JSON, &lt; 1 ms)"]
    E --> F["LetterCommitter /<br/>Segmenter + confidence rules"]
    F --> G[Sentence builder]
    G --> H["Text + Web Speech TTS"]
    G -. optional .-> I["LLM rewrite<br/>NVIDIA NIM / Ollama / vLLM"]
    I -.-> H
```

1. **Capture.** The webcam feed goes to MediaPipe in the browser (GPU, CPU fallback). Hands are read every frame, pose every
   second frame. **Video never leaves the browser.**
2. **Normalise.** `toFrame()` builds a canonical frame `{l, r, p}`. The dominant hand is always `r`, so left-handed signers are mirrored.
3. **Features.** `features.js` turns landmarks into numbers. It matches `features.py` exactly, and a shared fixture tests this.
4. **Predict.** A small MLP runs in plain JavaScript. Weights come from the backend as JSON and are cached for offline use.
5. **Decide.** Fingerspelling uses a hold-to-commit rule. Word signs use a motion-based segmenter, plus a sliding-window backup
   for signers who never pause clearly (stricter 0.85 to auto-add).
6. **Output.** Words become sentence chips, then text and speech. **Make English (AI)** sends the glosses to the LLM. You confirm the result before it is spoken.

### Architecture

```
Browser (React 18 + Vite + Tailwind)                       FastAPI (:8010, /api)           MongoDB
 webcam ─► MediaPipe GestureRecognizer + PoseLandmarker     /contributors /samples  ───►   contributors, samples
        ─► canonical frame {l, r, p}                        /samples/review /stats
        ─► features.js  (= features.py, parity-tested)      /models/train  (sklearn) ───►  models (weights JSON)
        ─► MLP forward pass (weights from /models/{id})     /models/latest /models/{id}
        ─► LetterCommitter | Segmenter + confidence rules   /llm/settings /test /gloss ──►  settings
        ─► sentence builder ─► Web Speech TTS / STT         /conversations /memories   ──►  conversations, messages, memories
 Video never leaves the browser.                            /practice                  ──►  practice
                                                              │
                                                              └─► NVIDIA NIM | Ollama | vLLM (OpenAI-compatible)
```

### Models

- **Model A (fingerspelling).** MLP 256→128 on 151 features per frame: hand-local landmarks of both hands, fingertip
  distances, presence flags and an inter-hand vector.
- **Model B (word signs).** MLP 128 on 16 resampled frames × 134 body-normalised features, plus wrist velocities
  (2,234 features).
- **Training** uses rotation / scale / jitter / time-warp augmentation. It uses a **signer-independent split** whenever
  ≥ 3 contributors exist. Otherwise the split type is shown.
- **Serving.** Weights are exported as JSON and run in the browser in < 1 ms. No TF.js download. Cached for offline use.

---

## Tech stack

| Layer | Technology | Why |
|---|---|---|
| Frontend | React 18, Vite 5, Tailwind CSS 3, React Router 6, lucide-react | Fast dev loop; easy high-contrast and large-text variants |
| Landmarks | MediaPipe Tasks Vision (GestureRecognizer + PoseLandmarker lite) | Runs in the browser, no video upload; also gives the demo gestures |
| Models | scikit-learn `MLPClassifier`, exported to JSON, small JS forward pass | Tiny, fast, works offline, no converter risk |
| Backend | FastAPI, Pydantic, Uvicorn, motor | Validation, OpenAPI docs, async I/O for the database and LLM |
| Database | MongoDB | Samples, model weights, chats and memories are document-shaped |
| LLM | One OpenAI-compatible client (httpx) for NVIDIA NIM, Ollama, vLLM | Switching provider is a settings change, not a code change |
| Speech | Web Speech API (TTS + speech-to-text) | Built into Chrome / Edge, free |
| Tests | pytest, Vitest, live smoke script | Feature parity, trainer, decision logic, full API round trip |

---

## Who it's for

| User | How they use SignSpeak |
|---|---|
| Deaf or hard-of-hearing signer | Signs to the camera; the app shows text and speaks it for a hearing person |
| Hearing person talking to a signer | Uses Conversation mode to type or dictate a reply, shown in large text |
| ISL learner or student | Uses Practice (countdown, score, streak) and the AI assistant ("How do I sign this?") |
| Data contributor | Consents, records landmark samples, reviews them and trains models |
| Developer or evaluator | Switches the LLM provider and uses the debug panel (key `D`) |

**Good fits:** short everyday exchanges, ISL learning, building consented ISL landmark datasets, and accessibility research or
hackathon projects. **Not a fit:** medical, legal or emergency communication.

---

## Getting started

### Prerequisites

- Python 3.11+
- Node 18+
- MongoDB running on `localhost:27017`
- Chrome or Edge (Web Speech and the MediaPipe GPU delegate)
- Optional: an NVIDIA API key (from build.nvidia.com), or a local Ollama / vLLM server

### Run with one command (Windows PowerShell)

```powershell
.\start.ps1
```

On first run it creates the Python venv, installs backend and frontend dependencies, and copies
`backend/.env.example` to `backend/.env`. It then starts both servers and opens the browser.

- App: http://localhost:5173
- API docs: http://127.0.0.1:8010/docs

### Run manually

```powershell
cd backend
python -m venv .venv; .\.venv\Scripts\pip install -r requirements.txt
copy .env.example .env      # then set NVIDIA_API_KEY in .env
.\.venv\Scripts\python -m uvicorn app.main:app --port 8010 --reload

cd ..\frontend
npm install; npm run dev    # http://localhost:5173  (Vite proxies /api to :8010)
```

### Environment variables (`backend/.env`)

| Variable | Default | Purpose |
|---|---|---|
| `MONGO_URI` | `mongodb://localhost:27017` | MongoDB connection |
| `MONGO_DB` | `signspeak` | Database name |
| `NVIDIA_API_KEY` | *(empty)* | Key for `https://integrate.api.nvidia.com/v1`. Keep it secret; never commit it |
| `DEFAULT_LLM_PROVIDER` | `nvidia` | `nvidia`, `ollama` or `vllm` (can be changed later in Settings) |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Allowed frontend origins |

### Switching the LLM

Go to Settings → **AI model provider**:

- **NVIDIA** (default): `https://integrate.api.nvidia.com/v1`, model `nvidia/nemotron-3.5-lightning-30b-a3b`, key from `backend/.env`.
- **Ollama**: `ollama serve` + `ollama pull llama3.2` → `http://localhost:11434/v1`.
- **vLLM**: `vllm serve <model> --port 8000` → `http://localhost:8000/v1`.

Use 🔍 to list the provider's models, click **Test connection**, then **Save & use**.
If NVIDIA returns HTTP 410, the model was retired. Pick another one from the 🔍 list.

### Train your own model (5-minute demo script)

1. **Camera setup** → all checks go green.
2. **Contribute** → consent → record 5× each of `A`, `B`, `C`, `nothing` (auto-accept on) → Train & models → **Train now** (Model A).
3. **Fingerspell** → spell "CAB" → Speak.
4. **Word signs** (demo gestures or your trained words) → "hello good" → **Make English (AI)** → Speak.
5. **Conversation** → type or speak a reply → it is shown large.
6. **Practice** → letters → score + streak. **AI assistant** → "How do I sign thank you?" → check the Memory panel.

Label rules: letters and digits are UPPERCASE (`A`, `7`), word signs are lowercase (`thank you`), and the idle class is `nothing`.
For real accuracy, record many different signers (see Roadmap).

---

## Project structure

```
Sign Speak/
├── start.ps1                 # one-command launcher (Windows)
├── backend/
│   ├── app/
│   │   ├── main.py, config.py, db.py, schemas.py
│   │   ├── routers/          # data, models, llm, chat, practice
│   │   ├── services/         # llm.py (provider client), memory.py (chat memory)
│   │   └── ml/               # features.py, trainer.py
│   ├── tests/                # test_ml.py, synthetic.py, smoke_e2e.py
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   └── src/
│       ├── pages/            # Home, Setup, Spell, Signs, Talk, Practice, Contribute, Assistant, Settings
│       ├── components/       # CameraView, Recognition, SkeletonPlayer, ...
│       ├── hooks/            # useLandmarker, useRecognizer, useModels, useSentence, useSpeech
│       ├── ml/               # features.js, mlp.js, segmenter.js, smoothing.js, sentence.js
│       └── lib/              # api.js, i18n.js, storage.js
├── docs/
│   ├── fixtures/features_fixture.json   # Python ⇄ JS feature parity
│   └── media/                # banner, demo GIF, demo video
└── project-docs/             # project overview, build journey, Q&A notes
```

---

## Privacy & ethics

- **Video stays on the device.** Camera frames are processed in the browser. There is no code path that uploads video or images.
- **Landmarks only.** Contributions store landmark coordinates (rounded to 5 decimals) under an anonymous contributor ID, after explicit consent.
- **Consent.** Guardian consent is required under 18 (DPDP Act 2023 awareness). The backend rejects registration otherwise.
- **Delete my data.** A contributor can delete their record and all their samples.
- **API keys stay server-side.** The settings API returns only a masked key.
- **LLM trade-off.** Chat text and glosses go to the chosen LLM provider. With Ollama or vLLM this can stay local; with NVIDIA it goes to the cloud.
- **No overclaiming.** The app and this README state that SignSpeak is a recognition aid, not an interpreter.

> **Not production-hardened.** API endpoints have no authentication yet, and a key typed into Settings is stored in MongoDB
> in plain form. This is fine for a local demo, not for a public deployment.

---

## API overview

All routes are under `/api`. Full interactive docs: http://127.0.0.1:8010/docs

| Area | Endpoints |
|---|---|
| Health | `GET /api/health` |
| Contributors & data | `POST /contributors`, `GET/DELETE /contributors/{cid}`, `POST/GET /samples`, `GET /samples/review`, `GET/PATCH/DELETE /samples/{sid}`, `GET /stats` |
| Models | `POST /models/train`, `GET /models/latest`, `GET /models`, `GET/DELETE /models/{mid}` |
| LLM | `GET/PUT /llm/settings`, `POST /llm/settings/reset`, `POST /llm/test`, `POST /llm/models`, `POST /llm/gloss` |
| Assistant | `GET/POST /conversations`, `GET/DELETE /conversations/{cid}`, `POST /conversations/{cid}/messages`, `GET/POST/DELETE /memories`, `DELETE /memories/{mid}`, `POST /chat/quick` |
| Practice | `POST /practice`, `GET /practice/stats`, `DELETE /practice` |

---

## Testing

```powershell
cd backend;  .\.venv\Scripts\python -m pytest -q tests     # features, parity fixture, trainer
cd frontend; npm test                                       # JS parity, letter commit, segmenter, sentence rules
cd backend;  .\.venv\Scripts\python tests\smoke_e2e.py       # live API: upload → train → fetch → chat (cleans up)
```

The smoke test needs the backend running.

---

## Limitations & roadmap

**Limitations**

- Accuracy depends entirely on the recorded data. Aim for ≥ 20 signers (ideally Deaf ISL users) and the ISLRTC reference forms.
- Landmark MLPs cannot see facial expressions or fine finger contact. Word signs are isolated; there is no continuous signing or ISL grammar.
- Many signs differ by region; one dictionary form is a simplification.
- Lighting, camera angle, hand occlusion and distance all affect landmarks.
- MediaPipe files load from a CDN, so the first load needs internet.
- Browser support: Chrome or Edge.

**Next steps**

- PWA offline caching and self-hosted MediaPipe assets
- IndexedDB upload queue
- Reviewer authentication (JWT)
- Larger vocabulary (300–500 signs), personal calibration, Hindi output
- Continuous signing

---

## Author

**Shubham Tade**

- Portfolio: https://www.shubhamtade.in
- LinkedIn: https://www.linkedin.com/in/shubham-tade/
- GitHub: https://github.com/shubhamtade
