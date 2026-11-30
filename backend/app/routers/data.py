"""Data collection: contributors, samples, review queue, stats."""
import random
import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Query

from ..db import clean, get_db, oid
from ..schemas import ContributorIn, ReviewPatch, SampleBatch

router = APIRouter(tags=["data"])


def now():
    return datetime.now(timezone.utc)


def norm_label(label: str, kind: str) -> str:
    """Fingerspelling letters/digits stay uppercase (A-Z, 0-9); word signs are lowercase."""
    label = label.strip()
    return label.upper() if kind == "static" and len(label) == 1 else label.lower()


@router.post("/contributors")
async def register_contributor(body: ContributorIn):
    if body.age_group == "under18" and not body.guardian_consent:
        raise HTTPException(400, "Contributors under 18 need guardian consent (DPDP Act 2023).")
    cid = "c_" + secrets.token_hex(4)
    doc = {"_id": cid, **body.model_dump(), "token": secrets.token_urlsafe(16), "created_at": now()}
    await get_db().contributors.insert_one(doc)
    return {"contributor_id": cid, "token": doc["token"], "handedness": body.handedness}


@router.get("/contributors/{cid}")
async def get_contributor(cid: str):
    db = get_db()
    doc = await db.contributors.find_one({"_id": cid}, {"token": 0})
    if not doc:
        raise HTTPException(404, "Contributor not found")
    doc["n_samples"] = await db.samples.count_documents({"contributor_id": cid})
    return clean(doc)


@router.delete("/contributors/{cid}")
async def delete_contributor(cid: str):
    db = get_db()
    res = await db.samples.delete_many({"contributor_id": cid})
    await db.contributors.delete_one({"_id": cid})
    return {"deleted_samples": res.deleted_count}


@router.post("/samples")
async def upload_samples(batch: SampleBatch):
    db = get_db()
    docs = []
    for s in batch.samples:
        if not await db.contributors.find_one({"_id": s.contributor_id}):
            raise HTTPException(400, f"Unknown contributor {s.contributor_id}")
        d = s.model_dump()
        d["label"] = norm_label(d["label"], s.kind)
        # review policy: all low-confidence samples + random 10%
        low = s.confidence is not None and s.confidence < 0.6
        d.update(status="pending", needs_review=low or random.random() < 0.1, created_at=now())
        docs.append(d)
    res = await db.samples.insert_many(docs)
    return {"inserted": len(res.inserted_ids), "ids": [str(i) for i in res.inserted_ids]}


@router.get("/samples")
async def list_samples(
    kind: str | None = None, label: str | None = None, contributor_id: str | None = None,
    limit: int = Query(50, le=500),
):
    q = {k: v for k, v in {"kind": kind, "label": label, "contributor_id": contributor_id}.items() if v}
    cur = get_db().samples.find(q, {"frames": 0}).sort("created_at", -1).limit(limit)
    return [clean(d) for d in await cur.to_list(limit)]


@router.get("/samples/review")
async def review_queue(limit: int = Query(20, le=100)):
    cur = get_db().samples.find({"needs_review": True, "status": "pending"}).sort("created_at", 1).limit(limit)
    return [clean(d) for d in await cur.to_list(limit)]


@router.get("/samples/{sid}")
async def get_sample(sid: str):
    doc = await get_db().samples.find_one({"_id": oid(sid)})
    if not doc:
        raise HTTPException(404, "Sample not found")
    return clean(doc)


@router.patch("/samples/{sid}")
async def review_sample(sid: str, body: ReviewPatch):
    upd = {"status": body.status, "needs_review": False, "reviewed_at": now()}
    if body.label:
        doc = await get_db().samples.find_one({"_id": oid(sid)}, {"kind": 1})
        upd["label"] = norm_label(body.label, (doc or {}).get("kind", "dynamic"))
    res = await get_db().samples.update_one({"_id": oid(sid)}, {"$set": upd})
    if not res.matched_count:
        raise HTTPException(404, "Sample not found")
    return {"ok": True}


@router.delete("/samples/{sid}")
async def delete_sample(sid: str):
    await get_db().samples.delete_one({"_id": oid(sid)})
    return {"ok": True}


@router.get("/stats")
async def stats():
    db = get_db()
    per_label = await db.samples.aggregate(
        [
            {"$match": {"status": {"$ne": "rejected"}}},
            {"$group": {"_id": {"kind": "$kind", "label": "$label"}, "n": {"$sum": 1},
                        "signers": {"$addToSet": "$contributor_id"}}},
            {"$sort": {"_id.kind": 1, "_id.label": 1}},
        ]
    ).to_list(None)
    per_signer = await db.samples.aggregate(
        [{"$group": {"_id": "$contributor_id", "n": {"$sum": 1}}}, {"$sort": {"n": -1}}]
    ).to_list(None)
    return {
        "total_samples": await db.samples.count_documents({}),
        "contributors": await db.contributors.count_documents({}),
        "pending_review": await db.samples.count_documents({"needs_review": True, "status": "pending"}),
        "per_label": [
            {"kind": r["_id"]["kind"], "label": r["_id"]["label"], "n": r["n"], "signers": len(r["signers"])}
            for r in per_label
        ],
        "per_signer": [{"contributor_id": r["_id"], "n": r["n"]} for r in per_signer],
    }
