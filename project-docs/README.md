# SignSpeak - Project Docs (presentation and interview prep)

These documents explain SignSpeak end to end so you can present it and answer questions confidently.
Everything here describes what the code in this repository actually does. Where the build differs from the
original requirements document (`SignSpeak — Complete Project Document.md`), the docs say so and give the reason.

## Files

| File | Use it for | Read time |
|---|---|---|
| `01-project-overview.md` | What the project is, who it is for, features per page, tech stack and why, architecture, data flow, privacy, limitations | 15 min |
| `02-build-journey.md` | Phase-by-phase story of how it was built, problems hit and how they were solved | 12 min |
| `03a-qa-project-frontend-vision.md` | Interview Q&A: pitch, React/frontend, computer vision and MediaPipe (Q1-Q29) | 20 min |
| `03b-qa-features-ml-realtime.md` | Interview Q&A: feature engineering, machine learning, real-time decision logic (Q30-Q60) | 25 min |
| `03c-qa-backend-db-llm.md` | Interview Q&A: FastAPI/Python, MongoDB, LLM integration and memory (Q61-Q90) | 25 min |
| `03d-qa-system-security-testing-behavioural.md` | Interview Q&A: system design, security/privacy, testing, accessibility, behavioural (Q91-Q124) | 25 min |
| `04-quick-revision.md` | One-page cheat sheet: key numbers, glossary, 60-second pitch. Read this last, just before presenting | 5 min |

## Suggested way to use them

1. Day before: read `01` then `02` once, slowly. Open the app and click through every page while reading the feature table.
2. Then work through the Q&A files. Cover the answer, say yours aloud, compare. Answers are short on purpose; add your own words.
3. Right before the presentation or interview: `04-quick-revision.md` only.
4. Questions are ordered basic to advanced inside each topic. If time is short, do the first 3-4 questions of every topic.

## Three things to be able to say without notes

- **What it is, honestly:** a sign recognition aid for fingerspelling and a small set of word signs, not an interpreter.
- **The key design choice:** all vision and inference run in the browser; video is never uploaded; only landmark numbers are, with consent.
- **The honest status:** the full pipeline works and is tested, but no real ISL model has been trained yet. That needs recorded data from real signers, and the app has the tool to collect it. Accuracy numbers must come from signer-independent evaluation on that data.

## Notes on accuracy of these docs

- No API keys or personal details appear here. The NVIDIA key lives only in `backend/.env`.
- Test counts quoted (pytest 8, vitest 9, live smoke test) are from the project memory as of 2026-11-30.
- Latency and accuracy figures that were never measured on real data are not quoted as results.
