# 03c - Interview Q&A: FastAPI and Python, MongoDB, LLM Integration

---

## Topic 7 - FastAPI and Python

**Q61. Why FastAPI?**
It gives request validation through Pydantic, automatic OpenAPI docs at `/docs`, native async support and good performance. For this project the async support matters because database and LLM calls are I/O-bound, and the validation gives a clear contract with the front end.

**Q62. What is the difference between `async def` and `def` endpoints?**
`async def` handlers run on the event loop and must not block; they use `await` for I/O. Plain `def` handlers run in a thread pool. All my handlers are `async` because they use motor and httpx, which are async. Blocking CPU work inside an `async def` would freeze every other request.

**Q63. How do you run model training without blocking the server?**
Training with scikit-learn is CPU-bound and takes seconds to minutes, so the endpoint calls `asyncio.to_thread(train, samples, kind)`. The event loop keeps serving other requests while the thread trains. Because of the GIL, heavy numeric work in numpy and sklearn releases the GIL in native code, so this works reasonably well for a single-user app.

**Q64. How do you prevent two trainings at the same time?**
A module-level `asyncio.Lock` per model kind. If the lock is already held the endpoint returns HTTP 409 "Training already running". Limitation: it is per process, so with several workers you would need a distributed lock or a job queue.

**Q65. How would you make training a proper background job?**
Return a job id immediately, run training in a worker (Celery, RQ or a separate process), store status and progress in the database, and let the front end poll or use server-sent events. That also survives restarts and scales across machines. For this MVP a synchronous request with a lock was enough.

**Q66. How are request bodies validated?**
Pydantic models in `schemas.py`. For example, `SampleIn` requires `kind` to be `static` or `dynamic`, label length 1-40, and 1 to 400 frames; `SampleBatch` allows at most 50 samples; chat content is limited to 4,000 characters. Invalid input gets a 422 response with details automatically, and the front end API wrapper joins messages for display.

**Q67. What does `lifespan` do in `main.py`?**
It is the startup and shutdown hook. On startup it creates MongoDB indexes (and logs an error instead of crashing if Mongo is unreachable); on shutdown it closes the client. It replaces the older `on_event` handlers.

**Q68. What are `BackgroundTasks` and where do you use them?**
They run a function after the response has been sent. In chat, after the assistant reply is returned, three tasks run: long-term memory extraction, rolling summary update and auto-title for a new conversation. This keeps the reply fast. Limitation: tasks live in the same process, are lost if it stops, and have no retry; for reliability use a queue.

**Q69. How is CORS configured and why is it needed?**
The browser blocks a page from `localhost:5173` calling an API on `localhost:8010` unless the server sends CORS headers. `CORSMiddleware` allows the origins from the `CORS_ORIGINS` setting (default the two local dev origins). In development Vite also proxies `/api`, so the browser sees one origin. In production list only your real domain, not `*`.

**Q70. How is configuration handled?**
`pydantic-settings` reads `backend/.env` into a `Settings` object (Mongo URI, DB name, NVIDIA key, default provider, CORS origins), cached with `lru_cache`. Secrets are never hard-coded; `.env` is not committed.

**Q71. How do you handle errors from external services?**
The LLM client catches `httpx` errors and non-2xx responses and raises `HTTPException(502, ...)` with a short readable message (provider name, status, first 300 characters of the body), so the front end can show it. 502 means the problem is the upstream provider, not the client request.

**Q72. What would you add for production readiness?**
Authentication and authorisation, rate limiting, structured logging with request ids, health and readiness probes (a health endpoint already pings Mongo), pagination limits (partly there), running behind a reverse proxy with HTTPS, multiple workers, secrets from a vault, and tests in CI.

---

## Topic 8 - MongoDB

**Q73. What collections do you have?**
`contributors`, `samples`, `models`, `settings` (a single document with `_id "llm"`), `conversations`, `messages`, `memories` and `practice`.

**Q74. Why MongoDB and not SQL?**
Samples are nested, variable-length structures (a list of frames with optional hands and pose), and trained models are nested JSON weights. Chat memory documents are also document-shaped. A document store avoids joins and migrations while the shape is still changing. For strict relational reporting I would consider PostgreSQL, which is what the requirements document suggested.

**Q75. How is a sample document shaped?**
Contributor id, kind (`static` or `dynamic`), label, handedness, variant, device, fps, a `frames` array of `{l, r, p, t}` landmark objects, an optional model confidence, plus server fields: status (pending, accepted, rejected), `needs_review`, `created_at`. Only landmark coordinates are stored; there is no image field.

**Q76. Which indexes did you create and why?**
`samples` on `(kind, label)` and on `contributor_id` and `status` for stats, filtering and training queries; `models` on `(kind, version desc)` to get the latest quickly; `messages` on `(conversation_id, created_at)` to load a chat in order; `conversations.updated_at` for the recent list; `practice.created_at`. A compound index serves queries that filter on its prefix.

**Q77. What is the review queue query and how does the policy work?**
At upload each sample gets `status: pending` and `needs_review` true if its confidence is under 0.6 or a 10 percent random draw hits. The queue is `needs_review: true, status: pending`, oldest first. Reviewing sets status and clears the flag. It focuses scarce reviewer time on likely-bad samples and keeps a random audit.

**Q78. Show an aggregation you wrote.**
Stats groups non-rejected samples by `(kind, label)`, counting samples and collecting distinct contributors with `$addToSet`, then sorts; a second pipeline counts samples per contributor. Practice stats groups by target and sums correct attempts with `$cond`. This produces dataset coverage tables without pulling documents to Python.

**Q79. How do you deal with ObjectId?**
`ObjectId` is not JSON-serialisable and is a different type from the string in the URL. `oid()` converts a path string to ObjectId and returns 400 for invalid ones; `clean()` converts ObjectIds to strings and renames `_id` to `id` on the way out. Contributors use human-readable string ids (`c_` plus hex), settings use `"llm"`, and the rest use ObjectId, so each query must use the right type; messages reference `conversation_id` as ObjectId.

**Q80. What about document size limits?**
Mongo documents max out at 16 MB. A static model is small, and the 2,234-input word model with 128 hidden units is roughly 300,000 numbers, a few MB of JSON. A bigger vocabulary or hidden layer could approach the limit. Options: GridFS, object storage with only a URL in Mongo, or quantised binary weights. Also a sample with 400 frames of landmarks is a few hundred KB, which is why uploads are limited to 50 samples per batch.

**Q81. Projection and why `{frames: 0}` in list queries?**
Frames are the heavy part of a sample. Listing endpoints exclude them, and weights are excluded when listing models or fetching the latest manifest, so lists stay fast. The full document is only fetched by id when needed (for example `/models/{id}` or reviewing a sample).

**Q82. How do you delete a user's data?**
`DELETE /contributors/{id}` removes all their samples with `delete_many` and then the contributor document, and returns the count. Without transactions, a crash between the two leaves an orphan contributor with no samples, which is harmless; for strict guarantees I would use a transaction on a replica set.

---

## Topic 9 - LLM integration

**Q83. What does "OpenAI-compatible" mean and why does it help?**
It means a server implements the same `/v1/chat/completions` request and response format and bearer-token auth as OpenAI. NVIDIA NIM, Ollama and vLLM all do. One HTTP client works for all of them; switching provider only changes base URL, model name and key.

**Q84. How is the provider switch implemented?**
Presets live in `config.py`. The active provider and edited values are stored in Mongo (`settings`, `_id "llm"`) and merged over the presets on load. The Settings page edits them, can list models (`GET /models` on the provider), test a connection and reset to defaults. Keys are masked in responses and an empty key field means "keep the existing key".

**Q85. Why NVIDIA as the default, and Ollama and vLLM as options?**
NVIDIA NIM gives a hosted, free-tier endpoint for quick development with strong models. Ollama runs models locally on a laptop, good for privacy and offline use. vLLM serves models on your own GPU server with high throughput. Having all three shows the design is not vendor-locked.

**Q86. What was the HTTP 410 issue?**
The first default NVIDIA model was retired by the provider, so calls returned 410 Gone. I added a model-list endpoint and a search button in Settings so you can pick any live model, and changed the default. Lesson: hosted model catalogues change, so never hard-code a model without a way to change it at runtime.

**Q87. What is a reasoning model and what problem did it cause?**
A reasoning model produces a hidden or visible chain of thought before the final answer, using tokens from the same `max_tokens` budget. With a small limit, such as 100 for a chat title, it spent everything on thinking and returned empty content. I made the provider's configured `max_tokens` a floor for every call, and when content is empty but reasoning exists I return a clear 502 explaining the cause.

**Q88. Why strip `<think>` blocks?**
Some reasoning models (Qwen, DeepSeek, Nemotron variants) include their thinking in the text wrapped in `<think>` tags. Showing that to users, or using it as a title, summary or gloss sentence, is wrong. A regex removes complete blocks, and if only a closing tag appears the text after it is kept.

**Q89. Explain the gloss-to-sentence prompt.**
The system prompt says the input is ISL glosses, tells the model that ISL word order is often subject-object-verb, question words come at the end and tense is shown by time signs, and instructs it to keep the meaning, add nothing, and reply with the sentence only. Temperature is 0.1 to reduce creativity. The UI shows the rewrite and the user decides whether to speak it, because an LLM can still hallucinate.

**Q90. Explain the chat memory design.**
Short-term: the last 12 messages go to the model. Summary: every 10 messages beyond that, older messages are summarised in under 150 words and added to the system prompt, so long chats keep context without growing the prompt. Long-term: after each exchange the LLM extracts up to 5 new durable facts about the user, deduplicated, and the 25 most recent are injected into every conversation. Users can see and delete them. Extraction runs in the background and failures are swallowed so chat always works.
