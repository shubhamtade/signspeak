"""Live end-to-end smoke test against a running backend (python tests/smoke_e2e.py).

Registers a throwaway contributor, uploads synthetic samples, trains both models,
fetches weights, runs a chat turn with memory, then deletes everything it created.
"""
import sys
from pathlib import Path

import httpx
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from synthetic import dynamic_sample, static_sample  # noqa: E402

B = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8010/api"
c = httpx.Client(base_url=B, timeout=180)
rng = np.random.default_rng(0)
created_models, cids = [], []


def ok(r):
    if r.status_code >= 400:
        raise SystemExit(f"FAIL {r.request.method} {r.request.url}: {r.status_code} {r.text[:300]}")
    return r.json()


try:
    print("health:", ok(c.get("/health")))
    for s in range(3):
        cid = ok(c.post("/contributors", json={"handedness": "right"}))["contributor_id"]
        cids.append(cid)
        samples = []
        for li, lab in enumerate(["A", "B", "nothing"]):
            for _ in range(3):
                samples.append({"contributor_id": cid, "kind": "static", "label": lab, "frames": static_sample(li + 900, rng)})
        for li, lab in enumerate(["hello", "water", "nothing"]):
            for _ in range(3):
                samples.append({"contributor_id": cid, "kind": "dynamic", "label": lab, "frames": dynamic_sample(li + 900, rng)})
        print("upload:", ok(c.post("/samples", json={"samples": samples}))["inserted"], "samples for", cid)
    print("stats total:", ok(c.get("/stats"))["total_samples"])
    for kind in ("static", "dynamic"):
        m = ok(c.post("/models/train", json={"kind": kind}))
        created_models.append(m["id"])
        print(f"trained {m['name']}: labels={m['labels']} split={m['metrics']['split']} eval={m['metrics']['eval'].get('accuracy')}")
        full = ok(c.get(f"/models/{m['id']}"))
        assert full["weights"]["layers"], "weights missing"
    print("latest manifest kinds:", list(ok(c.get("/models/latest")).keys()))

    conv = ok(c.post("/conversations", json={}))
    r = ok(c.post(f"/conversations/{conv['id']}/messages", json={"content": "Hi, I'm a left-handed learner. How do I sign 'thank you' in ISL? Two sentences."}))
    print("assistant:", r["assistant"]["content"][:200].replace("\n", " "))
    ok(c.delete(f"/conversations/{conv['id']}"))
    print("SMOKE TEST PASSED")
finally:
    for mid in created_models:
        c.delete(f"/models/{mid}")
    for cid in cids:
        c.delete(f"/contributors/{cid}")
    print("cleanup done")
