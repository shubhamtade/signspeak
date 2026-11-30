# SignSpeak — Complete Project Document

Nov 29, 2026 · @shubham

## 1. Overview

SignSpeak watches a person signing in front of a webcam and shows the recognised signs as text (and optional speech) in real time, entirely in the browser. MediaPipe extracts hand, body and face landmarks from each frame; a TensorFlow model trained on those landmarks recognises signs; a React app builds the words into readable text. It starts with Indian Sign Language (ISL) fingerspelling and a vocabulary of about 100 common signs, not full sentence translation.

### Problem

- India has millions of Deaf and hard-of-hearing people, and very few trained ISL interpreters, so everyday conversations at shops, clinics, banks and offices are hard.
- Most hearing people don't know any sign language.
- Existing tools mostly target American Sign Language (ASL) and need cloud servers or special hardware.

### Honest framing

Sign languages are full languages with their own grammar, facial expressions, body movement and use of space. Recognising isolated signs and fingerspelling is very different from translating sign language. SignSpeak v1 is a **sign recognition aid** for simple, short communication and learning, not an interpreter replacement. Say this clearly in the app and README, and involve Deaf signers in building and testing it.

### Goals

1. Recognise ISL fingerspelled letters (A–Z) and digits (0–9) at ≥ 95% accuracy for signers seen in training, ≥ 85% for new signers.
2. Recognise \~100 isolated ISL words (greetings, needs, places, questions) at ≥ 85% top-1 / ≥ 95% top-3 accuracy on new signers.
3. Run in real time in a browser: ≥ 20 FPS landmarks, a word shown within 1 s of finishing a sign, on a mid-range laptop.
4. Work offline after first load; no video leaves the device.
5. Turn recognised signs into readable text with simple word joining, and optional text-to-speech (English/Hindi).
6. Include a two-way mode: hearing person types or speaks, app shows text large (and later sign videos).
7. Ship a polished open-source demo showing CV + sequence modelling + web skills.

### Scope

| In scope (v1) | Out of scope (v1) |
| --- | --- |
| ISL fingerspelling (letters, digits) | Full ISL grammar translation to English sentences |
| \~100 isolated ISL word signs | Continuous signing with no pauses (Phase 3 research) |
| Browser app (desktop + mobile Chrome) | Sign generation / avatar signing (Phase 3) |
| Text output + text-to-speech | ASL or other sign languages (Phase 2 option) |
| Practice mode for learners | Medical/legal interpretation use |
| Data collection tool with consent | Native mobile apps (PWA instead) |

### Users

- **Deaf or hard-of-hearing signer:** signs short messages to a hearing person.
- **Hearing person:** reads the text or hears speech; replies by typing/speaking.
- **Learner:** practises fingerspelling and signs with feedback.
- **Contributor:** records signs for the dataset (with consent).

### Success metrics

| Metric | Target |
| --- | --- |
| Fingerspelling accuracy (new signers) | ≥ 85% per letter |
| Word sign top-1 / top-3 (new signers) | ≥ 85% / ≥ 95% |
| Latency: end of sign → text | ≤ 1 s |
| Landmark FPS (mid-range laptop, Chrome) | ≥ 20 |
| App size (first load incl. models) | ≤ 25 MB |
| Deaf user rating in usability tests | ≥ 4/5 for usefulness on simple tasks |

## 2. Features

The MVP has three modes (Fingerspell, Word signs, Conversation), a practice mode and a data collection tool. Phase 2 adds a bigger vocabulary, personal calibration, and sign videos for replies. Phase 3 explores continuous signing and sentence translation.

### Feature list

| # | Feature | Details | Phase |
| --- | --- | --- | --- |
| 1 | Camera setup | Choose camera, mirror toggle, framing guide ("show both hands and upper body"), light check | MVP |
| 2 | Landmark overlay | Hand skeletons (21 points each), upper-body pose, optional face points; toggle on/off | MVP |
| 3 | Fingerspell mode | Letters and digits; hold a letter \~0.5 s to commit; space and backspace gestures | MVP |
| 4 | Word sign mode | \~100 isolated ISL signs; sign → pause → word appears with confidence | MVP |
| 5 | Top-3 suggestions | When confidence is low, show 3 options to tap | MVP |
| 6 | Sentence builder | Words join into a line; simple auto-capitalisation and punctuation; edit by tap | MVP |
| 7 | Text-to-speech | Speak the sentence (Web Speech API), English or Hindi voice | MVP |
| 8 | Conversation mode | Split screen: signer side shows recognised text; hearing person types or speaks (speech-to-text) and reply shows large | MVP |
| 9 | Practice mode | Shows a target letter/word, user signs it, gets correct/try again + score | MVP |
| 10 | Data collection tool | Guided recording of signs as landmark sequences (not video by default), with consent screen | MVP |
| 11 | Offline / PWA | Installable; models cached; works without internet after first load | MVP |
| 12 | Settings | Dominant hand, signing speed, confidence threshold, TTS voice, high-contrast theme | MVP |
| 13 | Larger vocabulary | 300–500 signs grouped by topic (health, bank, travel, school) | Phase 2 |
| 14 | Personal calibration | User records 3 samples of their own signs; a small adapter fine-tunes on-device | Phase 2 |
| 15 | Reply as sign videos | Hearing person's reply shown as recorded ISL sign clips (from consenting signers) | Phase 2 |
| 16 | Phrase shortcuts | Common phrases recognised as one unit ("thank you", "where is the toilet") | Phase 2 |
| 17 | Hindi text output | Word labels mapped to Hindi as well as English | Phase 2 |
| 18 | ASL pack | Optional ASL model trained on public ASL datasets | Phase 2 |
| 19 | Continuous recognition | Sign stream without pauses (CTC / transformer sequence models) | Phase 3 |
| 20 | Gloss to sentence | LLM turns sign glosses ("ME HOSPITAL GO") into English ("I am going to the hospital"), with user confirmation | Phase 3 |
| 21 | Avatar signing | Text to signing avatar | Phase 3 |

### Starter vocabulary (example categories for \~100 signs)

| Category | Example words |
| --- | --- |
| Greetings + courtesy | hello, thank you, sorry, please, yes, no, good, bad |
| People | I/me, you, mother, father, friend, doctor, teacher |
| Needs | water, food, toilet, help, medicine, money, phone |
| Questions | what, where, when, who, why, how, how much |
| Places | home, hospital, school, bank, shop, bus stop |
| Time | today, tomorrow, yesterday, now, later, morning, night |
| Feelings + health | happy, sad, pain, sick, tired, hungry |
| Numbers | 0–10 (as signs, separate from digit fingerspelling) |

Finalise the list with Deaf ISL users, and use the standard sign forms from the ISL Research and Training Centre (ISLRTC) dictionary as reference; regional variations exist, so record which variant each sample uses.

## 3. Architecture

SignSpeak is a pipeline that runs entirely in the browser: camera → MediaPipe landmarks → features → TF.js models in a Web Worker → segmenter → sentence builder → speech. Training happens separately in Python, and the exported model files are bundled with the web app.

&#91;embedded content: SignSpeak architecture · browser pipeline + offline training\]

Only landmark coordinates are processed, never stored video. Training runs offline in Python and ships model files to the browser.

### Data flow for one word sign

1. The webcam frame goes to MediaPipe, which returns 21 points per hand plus upper-body pose.
2. The feature pipeline normalises the points and adds them to a 60-frame buffer.
3. The segmenter sees the hands rise and move (signing), then pause (end of sign).
4. The frames of that sign are resampled to 32 and sent to Model B in the worker.
5. Probabilities come back; confidence rules add the word, show top-3 choices, or ignore it.
6. The sentence builder shows the word; the user taps Speak to hear it.

### Design decisions

- **Landmarks, not pixels:** small inputs (a few hundred numbers per frame), fast training on small data, less affected by background and skin tone, and privacy-friendly.
- **Two models:** a fast static model for letters, a sequence model for signs with movement.
- **Browser-only inference:** no server costs, works offline, video never uploaded.
- **Web Worker:** keeps the camera view smooth while models run.
- **Same feature code in Python and TypeScript, with parity tests:** the most common cause of "works in training, fails in the app" is mismatched preprocessing.

## 4. Tech stack, sign language choice and hardware

Train in Python with TensorFlow/Keras on MediaPipe landmarks, then run everything in the browser: MediaPipe Tasks Vision (WebAssembly + WebGL/GPU) for landmarks, TensorFlow.js (or TFLite via WASM) for the classifier, and React for the UI. Target Indian Sign Language first; keep the pipeline language-agnostic so ASL can be added from public datasets. Check current library versions when you start.

### Why ISL first

- Your users and testers are in India, and ISL tools are far rarer than ASL ones, so it's more useful and stands out in a portfolio.
- ISL fingerspelling uses **two hands** for most letters (ASL uses one), so the model must handle both hands.
- ISL has regional variation; use the ISLRTC dictionary as the reference form and record variants.
- Trade-off: fewer public ISL datasets than ASL, so you'll record more of your own data (section 5).

### Software

| Layer | Choice | Notes / alternatives |
| --- | --- | --- |
| Landmark extraction (training) | MediaPipe Python: Hand Landmarker, Pose Landmarker, Face Landmarker (or legacy Holistic) | Holistic gives hands + pose + face in one call |
| Landmark extraction (browser) | `@mediapipe/tasks-vision` (WASM, GPU delegate) | Same models as Python so features match |
| Training | Python 3.11, TensorFlow 2.x / Keras, NumPy, scikit-learn | PyTorch also fine, but TF exports to TF.js easily |
| Static model | Small MLP on normalised hand landmarks | For fingerspelled letters/digits |
| Dynamic model | 1D-CNN + Transformer (or GRU/LSTM) over 30–60 frame sequences | For word signs |
| Export | `tensorflowjs_converter` → TF.js Layers/Graph model; or TFLite (int8) | Quantise to cut size |
| Browser inference | TensorFlow.js (WebGL / WASM backend) | ONNX Runtime Web is an alternative |
| Frontend | React 18 + Vite + TypeScript, Tailwind + shadcn/ui |  |
| Workers | Web Worker for model inference (keeps UI smooth) |  |
| Speech | Web Speech API: `speechSynthesis` (TTS), `SpeechRecognition` (STT, Chrome) | Online STT varies by browser |
| PWA | `vite-plugin-pwa` (Workbox) for offline caching |  |
| Storage | IndexedDB (Dexie) for settings, practice scores, collected samples before upload |  |
| Backend (optional) | FastAPI + PostgreSQL + object storage for contributed datasets | Only for data collection and model hosting |
| Experiment tracking | MLflow or Weights & Biases |  |
| Testing | pytest, Vitest, Playwright |  |

### Hardware

| Use | Minimum | Recommended |
| --- | --- | --- |
| Running the app | Laptop with 720p webcam, Chrome, 8 GB RAM; recent Android phone | Laptop with integrated GPU from the last \~5 years |
| Training | Google Colab / Kaggle free GPU | Local NVIDIA GPU (6 GB+) for faster experiments |
| Recording data | 720p webcam, plain background, even front light | 1080p webcam, tripod for phone, LED panel |

Landmark models are small; the classifier is a few MB at most. The bottleneck is landmark extraction per frame, which MediaPipe handles in real time on most modern laptops.

## 5. Dataset

The model is only as good as its signers. Combine a public ISL dataset (for word signs) with your own recordings from at least 15–20 different signers, ideally Deaf ISL users, recorded as landmark sequences with consent. Split train/test **by signer**, so the score reflects how the app works for someone new.

### Data sources

| Source | What | Use | Notes |
| --- | --- | --- | --- |
| INCLUDE (ISL) | Video dataset of \~260 ISL word signs from multiple signers | Pre-training / extra samples for word signs | Check the licence and terms before commercial use |
| ISLRTC dictionary videos | Reference forms of ISL signs | Choosing the standard form, sign guides in practice mode | Use as reference; ask permission before redistributing clips |
| Your recordings | Letters, digits, \~100 words from 15–20+ signers | Main training + test data | Recorded with consent through the collection tool |
| Public ASL datasets (WLASL, Kaggle ASL isolated signs / fingerspelling) | ASL | Phase 2 ASL pack, or pre-training the sequence model | Licences vary; some are research-only |

Dataset licences change and differ; read each one and keep a `DATA_LICENSES.md`.

### Recording targets

| Item | Target |
| --- | --- |
| Signers | ≥ 20 (mix of Deaf signers, interpreters, learners; varied age, gender, skin tone, handedness) |
| Fingerspelling | 36 classes (A–Z, 0–9) × 20 signers × 10 samples = 7,200 samples |
| Word signs | 100 words × 20 signers × 5 repetitions = 10,000 sequences |
| "Nothing" class | Idle hands, scratching face, talking, transitions: \~15% of data, so the model learns when no sign is happening |
| Conditions | Different rooms, lights, backgrounds, camera angles, sitting/standing, with/without glasses |

### Recording protocol (collection tool)

1. Consent screen: what is recorded (landmarks only by default; video only if they opt in), how it's used, the right to delete, contact info. Signer agrees and gets a contributor ID (no name stored with data).
2. Framing check: upper body, both hands visible, face visible, enough light.
3. Tool shows the target (letter or reference video of the word), counts down 3-2-1, records 2–3 s, plays it back as a skeleton.
4. Signer accepts or redoes; samples saved to IndexedDB, then uploaded when online.
5. Each sample stores: label, contributor ID, handedness, variant tag, device, FPS, timestamp, and the landmark sequence.
6. A reviewer (ideally a fluent signer) checks a random 10% and all low-confidence samples.

### Storage format

- One `.npz` (or Parquet) per sample: array `T × F` of landmarks + metadata JSON.
- Landmarks per frame: 21 × 3 per hand (x, y, z) × 2 hands, 33 pose points (use \~11 upper-body points), optional \~40 selected face points (lips, eyebrows, eyes) for non-manual markers.
- Missing hand → zeros + a `hand_present` flag.

### Splits

- Test: 4–5 signers never seen in training (signer-independent test).
- Validation: 2–3 other unseen signers for early stopping.
- Train: the rest. Also report a signer-dependent score (random split) separately, but never claim it as the headline number.

## 6. Features and models

Two models share one feature pipeline. A small MLP classifies single-frame hand shapes for fingerspelling; a 1D-CNN + Transformer classifies 30–60-frame landmark sequences for word signs. Landmarks are normalised for position, scale and handedness, so the model learns the sign, not where the person stands.

### Feature pipeline (same in Python and browser)

1. **Extract** per frame: left hand 21×3, right hand 21×3, upper-body pose (shoulders, elbows, wrists, nose; \~11 points × 3), optional face subset (\~40 points × 3).
2. **Handedness:** if the signer is left-handed, mirror x-coordinates so the dominant hand is always "right".
3. **Centre and scale:** subtract the mid-shoulder point; divide by shoulder width. For each hand, also compute a hand-local copy: subtract wrist, divide by the wrist–middle-finger-base distance.
4. **Derived features:** pairwise distances between fingertips, finger joint angles, hand-to-face and hand-to-chest distances, frame-to-frame velocity (for dynamic signs).
5. **Missing data:** zeros + presence flags; short gaps (≤ 3 frames) filled by linear interpolation.
6. **Sequence length:** resample each sign to a fixed T = 32 frames (or pad/crop to 48) for the dynamic model.

Keep this code in one place per language (`features.py` and `features.ts`) and unit-test that both give the same numbers on the same input (tolerance 1e-4).

### Model A: fingerspelling (static)

| Item | Value |
| --- | --- |
| Input | Hand-local landmarks of both hands + presence flags + fingertip distances (\~200 features) |
| Architecture | Dense 256 → Dropout 0.3 → Dense 128 → Dropout 0.3 → Dense 37 (36 classes + "nothing") softmax |
| Size | ≈ 100k parameters (< 0.5 MB) |
| Augmentation | Small rotation (±15°), scale (±10%), jitter noise, random landmark dropout |
| Note | A few ISL letters involve movement (e.g. J-like, H-like motions vary by variant): handle those with the dynamic model or a short 8-frame window |

### Model B: word signs (dynamic)

| Item | Value |
| --- | --- |
| Input | T = 32 frames × \~250 features (normalised landmarks + velocities) |
| Architecture | Linear projection 192 → 3 × \[1D depthwise conv (kernel 5) + BatchNorm\] → 2 Transformer encoder blocks (4 heads) → global average pool → Dropout 0.3 → Dense 101 (100 words + "nothing") |
| Alternative | 2-layer bidirectional GRU (128) if Transformers are slow on target devices |
| Size | \~1–2M parameters (\~2–4 MB float16, less with int8) |
| Augmentation | Time warping (speed ±20%), random frame drops, mirror (with label check), rotation, scale, shift, landmark dropout, mixup |
| Loss | Cross-entropy with label smoothing 0.1 |
| Optimiser | AdamW, lr 1e-3 with cosine decay, 100–150 epochs, early stopping on signer-independent validation |

### Training script outline

```python
import tensorflow as tf
from tensorflow.keras import layers

def build_dynamic(T=32, F=250, n_classes=101):
    x_in = layers.Input((T, F))
    x = layers.Dense(192)(x_in)
    for _ in range(3):
        x = layers.Conv1D(192, 5, padding="same", groups=192)(x)
        x = layers.BatchNormalization()(x)
        x = layers.Activation("swish")(x)
    for _ in range(2):
        a = layers.MultiHeadAttention(num_heads=4, key_dim=48)(x, x)
        x = layers.LayerNormalization()(x + a)
        f = layers.Dense(384, activation="swish")(x)
        x = layers.LayerNormalization()(x + layers.Dense(192)(f))
    x = layers.GlobalAveragePooling1D()(x)
    x = layers.Dropout(0.3)(x)
    out = layers.Dense(n_classes, activation="softmax")(x)
    return tf.keras.Model(x_in, out)

model = build_dynamic()
model.compile(optimizer=tf.keras.optimizers.AdamW(1e-3),
              loss=tf.keras.losses.CategoricalCrossentropy(label_smoothing=0.1),
              metrics=["accuracy", tf.keras.metrics.TopKCategoricalAccuracy(3)])
```

The grouped `Conv1D` (depthwise) needs a TF version that supports `groups`; use `DepthwiseConv1D` if available, or a plain `Conv1D` if conversion to TF.js complains. Check that every layer you use is supported by the TF.js converter before training a big model.

### Export

- `tensorflowjs_converter --input_format=keras model.keras web_model/` (or SavedModel → graph model), with `--quantize_float16` to halve size.
- Verify: run 100 test sequences through Python and TF.js; predictions must match (top-1 equal in ≥ 99% of cases).
- Version models (`fingerspell_v3`, `words100_v2`) with a `labels.json` and `features_version`.

## 7. Real-time inference and sentence building

In the browser, each video frame goes to MediaPipe for landmarks, then into a rolling buffer. Fingerspelling is decided per frame with smoothing; word signs are decided when the signer pauses (hands still or lowered), using the frames since the last pause. Confident results become text; low-confidence ones show three choices to tap.

### Loop (per frame, \~25–30 FPS)

1. `requestVideoFrameCallback` gives a frame; `handLandmarker.detectForVideo()` and `poseLandmarker.detectForVideo()` return landmarks (GPU delegate when available).
2. Features computed (same code as training) and pushed into a ring buffer of the last 60 frames.
3. Motion energy computed from wrist/fingertip velocity.
4. Draw skeleton overlay on a canvas over the mirrored video.
5. Post features to the inference Web Worker (TF.js) so the UI thread never blocks.

### Fingerspelling decision

- Run Model A on every 2nd frame.
- Smooth with a moving average of probabilities over the last 8 predictions.
- **Commit** a letter when the same class has probability ≥ 0.8 for ≥ 0.5 s and the hand is fairly still.
- Same letter twice ("LL"): require a short hand movement or a release between commits.
- Gestures: open palm swipe right = space, swipe left = backspace (or on-screen buttons).
- Words formed from letters can be checked against a dictionary for suggestions ("HELO" → "HELLO?").

### Word sign segmentation

| State | Rule |
| --- | --- |
| Idle | Hands not visible or resting low (below the chest line) with low motion |
| Signing | Hands raised and motion above threshold for ≥ 5 frames → start collecting |
| End of sign | Motion below threshold for ≥ 8 frames (\~0.3 s), or hands drop to rest |
| Classify | Resample collected frames to T = 32; run Model B |
| Too short / too long | < 10 frames ignored; > 90 frames: classify sliding windows and take the best |

Also run Model B on a sliding window every \~0.5 s as a backup, so signers who don't pause clearly still get results.

### Confidence handling

| Top-1 probability | Action |
| --- | --- |
| ≥ 0.75 and "nothing" is not top | Add word to sentence automatically |
| 0.45 – 0.75 | Show top-3 chips; tap to choose (or sign again) |
| < 0.45, or "nothing" top | Ignore; show "Not sure, please sign again" |

Thresholds are starting points; tune them on validation data and let users choose "fast" vs "careful" mode.

### Sentence builder

- Words appear as editable chips; tap to replace with another top-3 option or delete.
- Simple rules: capitalise first word, "?" when a question sign (what/where/why/how) is present, merge repeated words.
- Sign glosses follow ISL word order (often different from English). v1 shows them as-is with a note; Phase 3 can offer an LLM rewrite into English that the signer confirms before speaking.
- **Speak** button reads the sentence with Web Speech API (English or Hindi voice); auto-speak option.
- **Clear** and **Copy** buttons; history of the last 20 sentences in the session (not saved unless the user chooses).

### Conversation mode

- Left: signer camera + recognised sentence.
- Right: hearing person's reply via typing or speech-to-text (Web Speech API where supported), shown in large text facing the signer.
- Rotate-screen option on phones so each person sees their side.

## 8. React app

The app is a React + Vite PWA with 8 screens. The main screen is a large mirrored camera view with the skeleton overlay, a big text bar for the recognised sentence, and clear buttons for Speak, Clear and mode switching. All recognition runs on the device; the camera stream never leaves the browser.

### Screens

| Route | Screen | What's on it |
| --- | --- | --- |
| `/` | Home | What SignSpeak can and can't do (honest framing), three mode cards, "Allow camera" button, language choice |
| `/setup` | Camera setup | Camera picker, framing guide overlay (silhouette), light check, dominant hand, test: "raise both hands" |
| `/spell` | Fingerspell | Camera + overlay, current letter with confidence ring, word being spelled, space/backspace buttons, suggestions |
| `/signs` | Word signs | Camera + overlay, state indicator (Ready / Signing / Thinking), sentence chips, top-3 choices, Speak/Clear/Copy |
| `/talk` | Conversation | Split view: signer text and hearing person's typed/spoken reply in large text; flip button for phones |
| `/practice` | Practice | Pick a set (letters, greetings, needs…), reference clip or picture, "Your turn" with countdown, score and streak, progress per sign |
| `/contribute` | Data collection | Consent screen, contributor ID, guided recording queue, playback as skeleton, upload status |
| `/settings` | Settings | Thresholds (fast / balanced / careful), overlay on/off, TTS voice and speed, theme (high contrast, large text), clear local data, about + licences |

### Key components

- `CameraStream` (getUserMedia, mirror, resolution 640×480 or 1280×720), `LandmarkCanvas` (draws hands/pose), `FramingGuide`.
- `useLandmarker()` hook: loads MediaPipe Tasks models once, runs `detectForVideo`, returns landmarks + FPS.
- `useRecognizer()` hook: talks to the inference Worker, keeps state machine (idle/signing/classifying), exposes results.
- `SentenceBar` (chips, edit, speak), `TopKChooser`, `ConfidenceRing`, `StateBadge`, `PracticeCard`, `ConsentForm`, `RecordQueue`.
- `inference.worker.ts`: loads TF.js models (WebGL backend, WASM fallback), feature computation, smoothing.

### Performance in the browser

- Load models lazily per mode; show a progress bar on first load; cache with the service worker.
- MediaPipe GPU delegate first, CPU fallback; lower resolution (480p) on weak devices automatically if FPS < 15.
- Run Model A every 2nd frame, Model B only at segment end + every 0.5 s.
- Warm up models with a dummy input on load to avoid a slow first prediction.
- Show FPS and latency in a debug panel (toggle with `D`).

### Accessibility in the UI

- Designed for Deaf users first: everything visual, no sound-only signals; vibration on phones for "word added".
- Large readable text (sentence bar 28–36 px), high-contrast theme, captions-style layout.
- Keyboard navigation and screen-reader labels for hearing users with visual impairments.
- English and Hindi interface; ISL sign names shown in both.

## 9. Backend, repo structure and deployment

The app needs no backend to recognise signs: it's static files (HTML, JS, models) served from any host. A small FastAPI backend is optional, used only to receive contributed training samples and to serve new model versions. The repo holds the training code, the web app and the optional server.

### Optional backend (FastAPI)

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/contributors` | Register a contributor ID with consent version and timestamp (no name required) |
| POST | `/samples` | Upload a batch of landmark samples (gzip JSON / npz) with labels and metadata |
| DELETE | `/contributors/{id}` | Delete all samples from a contributor (right to withdraw) |
| GET | `/samples/review` | Queue for reviewers (low confidence, random 10%) |
| PATCH | `/samples/{id}` | Reviewer: accept / reject / relabel |
| GET | `/models/latest` | Manifest of current model versions + URLs + hashes |
| GET | `/stats` | Samples per sign and per signer (find gaps) |

Storage: PostgreSQL for metadata, object storage (S3/MinIO) for sample files. Auth: reviewer accounts (JWT); contributor uploads use a per-device token with rate limits.

### Folder layout

```text
signspeak/
├── training/
│   ├── signspeak_ml/
│   │   ├── extract.py          # video → landmarks (MediaPipe Python) for public datasets
│   │   ├── features.py         # normalisation + derived features (mirrors features.ts)
│   │   ├── datasets.py         # loaders, signer-based splits, augmentation
│   │   ├── models.py           # static MLP, dynamic CNN+Transformer
│   │   ├── train.py  evaluate.py  export_tfjs.py
│   ├── configs/                # fingerspell.yaml, words100.yaml
│   ├── notebooks/              # Colab training notebook
│   └── tests/                  # feature parity, shapes, split leakage checks
├── web/
│   ├── src/
│   │   ├── pages/              # Home, Setup, Spell, Signs, Talk, Practice, Contribute, Settings
│   │   ├── components/         # CameraStream, LandmarkCanvas, SentenceBar, TopKChooser...
│   │   ├── hooks/              # useLandmarker, useRecognizer, useSpeech
│   │   ├── ml/                 # features.ts, segmenter.ts, smoothing.ts
│   │   ├── workers/inference.worker.ts
│   │   └── locales/en.json, hi.json
│   ├── public/models/          # fingerspell_v1/, words100_v1/, labels.json, mediapipe .task files
│   └── vite.config.ts          # PWA plugin
├── server/                     # optional FastAPI collection backend
├── docs/                       # architecture.png, model-card.md, data-card.md, accessibility.md
├── DATA_LICENSES.md
└── README.md
```

### Deployment

| Part | Where | Notes |
| --- | --- | --- |
| Web app | Vercel, Netlify, Cloudflare Pages or GitHub Pages | Must be HTTPS (camera access needs a secure context) |
| Models | Same static host or a CDN; cache-busting by version folder | Set long cache headers; service worker caches for offline |
| MediaPipe WASM + `.task` files | Self-host in `public/` instead of a third-party CDN | Offline support and stable versions |
| Optional backend | Render / Railway / small VM + managed Postgres + S3-compatible storage | Only needed for data collection |
| Training | Colab / Kaggle notebooks, or local GPU | Log runs in MLflow/W&B |

### Release steps

1. Train and evaluate on the signer-independent test set; write results into the model card.
2. Export to TF.js; run the parity test.
3. Copy into `web/public/models/<name>_vN/`; update `labels.json` and the manifest.
4. `npm run build`; test on Chrome desktop, Android Chrome and Safari (iOS behaviour differs).
5. Deploy; verify offline mode by reloading with network disabled.

## 10. Evaluation, accessibility, privacy, testing and performance

Measure accuracy on signers the model has never seen, test with Deaf users in real situations, and keep all video on the device. A model card and data card in the repo state exactly what the model can and can't do, and who it was tested on.

### Model evaluation

| Metric | How | Target |
| --- | --- | --- |
| Fingerspelling accuracy | Per class, signer-independent test set | ≥ 85% (report worst 5 letters) |
| Word top-1 / top-3 | Signer-independent test set | ≥ 85% / ≥ 95% |
| Confusion pairs | Confusion matrix; list most-confused sign pairs | Use to add data or merge/rename signs |
| "Nothing" precision | How often idle movement is wrongly read as a sign | False sign rate ≤ 1 per minute of idle |
| Robustness splits | Accuracy by lighting, background, camera, handedness, skin tone, glasses | Gaps ≤ 5 points, or documented |
| Live accuracy | 10 people sign a scripted list of 30 signs in the app | ≥ 80% correct without retries |
| Speed | FPS, end-of-sign → text latency on 3 device tiers | ≥ 20 FPS, ≤ 1 s on mid-range |

### Usability testing with Deaf users

- Recruit 5–10 Deaf ISL users (through local Deaf associations or ISL schools); pay them for their time.
- Tasks: order at a shop counter, ask for directions, tell a doctor about pain, practise fingerspelling.
- Collect: success rate, retries, time per message, ease rating, and what they found frustrating or wrong.
- Ask specifically about sign variants the app doesn't recognise and about the honest-framing text.
- Feed findings back into the vocabulary, thresholds and UI.

### Privacy

- Camera frames are processed in the browser and never uploaded.
- Data contribution is opt-in, with a consent screen; stores landmarks only by default (no face images); video only with separate explicit consent.
- Contributor ID instead of names; delete-all-my-data button.
- Face landmarks (if used for facial expressions) are still personal data: keep them only in contributed samples with consent; consider dropping them in v1.
- In India, check obligations under the Digital Personal Data Protection Act, 2023, especially for contributors under 18 (guardian consent).
- No analytics on what people sign; optional anonymous counters (FPS, model version) only with consent.

### Testing

| Area | Tests | Tool |
| --- | --- | --- |
| Feature parity | Python vs TypeScript features on the same landmarks | pytest + Vitest with shared fixtures |
| Splits | No signer appears in both train and test | pytest |
| Models | Shapes, save/load, TF.js conversion parity | pytest + Node TF.js script |
| Segmenter | Synthetic motion sequences: start/end detection, short/long signs | Vitest |
| Smoothing + commit | Letter commit timing, double letters, low confidence | Vitest |
| UI flows | Camera permission denied, model load failure, offline reload, mode switching | Playwright (fake camera stream from a recorded video) |
| Devices | Chrome/Edge desktop, Android Chrome, iOS Safari, low-end laptop | Manual matrix |

### Performance targets

| Device tier | Landmark FPS | End-of-sign → text |
| --- | --- | --- |
| Mid-range laptop (integrated GPU) | ≥ 25 | ≤ 0.8 s |
| Low-end laptop (CPU only) | ≥ 12 | ≤ 1.5 s |
| Mid-range Android phone | ≥ 15 | ≤ 1.2 s |

Targets to measure against, not results; record real numbers per device in the README.

### Model card and data card

- **Model card:** intended use (short communication aid, learning), not intended for (medical, legal, emergency interpretation), training data summary, signer-independent results, known failure cases, fairness splits.
- **Data card:** sources and licences, number of signers and demographics (self-reported, optional), recording conditions, consent process, variants recorded.

## 11. Roadmap, risks and launch plan

A working MVP takes about 6 weeks part-time, with the demo and launch in week 7. Data collection runs alongside the build from week 1, because more signers is the single biggest lever on accuracy.

### Build plan (one step after another)

1. **Week 1: Landmarks + fingerspelling prototype.** MediaPipe in Python on webcam, feature pipeline, record yourself + 3 friends for A–Z/0–9, train the MLP, live demo in a Python window. Contact a local Deaf association or ISL school about participation. *Gate: ≥ 90% on your own signing.*
2. **Week 2: Collection tool + web landmarks.** React app with MediaPipe Tasks in the browser, `features.ts` with parity tests, contribute page with consent, IndexedDB, optional FastAPI upload. *Gate: Python and browser features match.*
3. **Week 3: Data drive.** Recording sessions with 15–20 signers (fingerspelling + 100 words + nothing class); extract landmarks from INCLUDE if its licence allows; review samples. *Gate: ≥ 15 signers, all 100 words covered.*
4. **Week 4: Word sign model.** CNN + Transformer training with augmentation, signer-independent evaluation, confusion analysis, TF.js export + parity. *Gate: ≥ 80% top-1 on unseen signers (then iterate toward 85%).*
5. **Week 5: Real-time app.** Inference worker, segmenter, smoothing, sentence builder, top-3 chooser, TTS, conversation mode, PWA offline. *Gate: end-of-sign → text ≤ 1 s on a mid-range laptop.*
6. **Week 6: Practice mode + testing.** Practice screens, settings, accessibility pass, device matrix, usability test with 5 Deaf users, fixes. *Gate: users complete 3 of 4 tasks successfully.*
7. **Week 7: Ship.** Model card, data card, README, demo video, deploy, GitHub release.
8. **Phase 2:** 300–500 signs, personal calibration, sign video replies, phrase shortcuts, Hindi output, ASL pack.
9. **Phase 3:** continuous signing (CTC/sequence-to-sequence), gloss-to-English with confirmation, signing avatar.

### Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Too few signers → poor accuracy on new people | App works only for you | Recruit 20+ signers, signer-independent testing, personal calibration in Phase 2 |
| Overclaiming ("translates sign language") | Harms trust and Deaf users | Honest framing in app and README; built with Deaf input |
| Regional sign variation | Common signs not recognised | Record variants, use ISLRTC forms as default, top-3 choices |
| Similar-looking signs | Confusion | Add face/pose features, more data for confused pairs, top-3 UI |
| Facial expressions and grammar ignored | Meaning lost (questions, negation) | Document limits; Phase 3 non-manual features |
| Dataset licences | Can't publish models | Rely on own consented data; check every licence |
| Low-end phones too slow | Poor experience | 480p fallback, CPU paths, every-2nd-frame inference |
| Lighting / background clutter | Missing landmarks | Setup screen checks, guidance, augmentation |
| Privacy concerns | Contributors hesitate | Landmarks only, no video by default, delete button, clear consent |

### Demo and portfolio plan

- **Demo video (2 min):** setup screen → fingerspell your name → sign "hello, I need water, where toilet?" → sentence appears and is spoken → conversation mode reply → practice mode score. Ideally feature a Deaf signer (with permission and credit).
- **README:** honest framing, GIF, architecture diagram, signer-independent results table, confusion highlights, privacy design, model card link, how to contribute data.
- **Live demo:** PWA link that works on phones.
- **Portfolio:** move SignSpeak from "next up" to "live"; it shows CV, sequence modelling, browser ML and accessibility thinking.
- **Where it helps:** hackathons with social-impact tracks, accessibility grants and CSR programmes, and partnerships with ISL schools.

### Master checklist

- [ ] Contact Deaf association / ISL school; agree on involvement and payment
- [ ] Vocabulary of \~100 signs reviewed by fluent signers
- [ ] Feature pipeline in Python + TypeScript with parity tests
- [ ] Collection tool with consent, landmarks-only default, delete option
- [ ] Data from ≥ 15–20 signers + nothing class; reviewed
- [ ] Signer-independent splits
- [ ] Fingerspelling MLP trained and evaluated
- [ ] Word sign CNN+Transformer trained and evaluated
- [ ] TF.js export + parity check
- [ ] Browser landmarks + inference worker
- [ ] Segmenter, smoothing, confidence handling
- [ ] Sentence builder, top-3 chooser, TTS
- [ ] Conversation mode
- [ ] Practice mode
- [ ] PWA offline
- [ ] Accessibility pass (visual-only feedback, large text, contrast)
- [ ] Device test matrix
- [ ] Usability test with Deaf users
- [ ] Model card, data card, DATA\_LICENSES.md
- [ ] README, demo video, deployment

### Open questions

- Do you have contacts in the Deaf community or an ISL school to help with data and testing? This decides the timeline more than any code.
- ISL only, or also an ASL pack early for wider portfolio reach?
- Include face landmarks in v1 (better accuracy, more privacy concerns) or hands + pose only?
