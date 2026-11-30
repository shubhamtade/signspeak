"""Train / version / serve the recognition models."""
import asyncio
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException

from ..db import clean, get_db, oid
from ..ml.trainer import TrainingError, train
from ..schemas import TrainRequest

router = APIRouter(prefix="/models", tags=["models"])
NAMES = {"static": "fingerspell", "dynamic": "words"}
_locks = {"static": asyncio.Lock(), "dynamic": asyncio.Lock()}


@router.post("/train")
async def train_model(body: TrainRequest):
    lock = _locks[body.kind]
    if lock.locked():
        raise HTTPException(409, "Training already running for this model")
    async with lock:
        db = get_db()
        samples = await db.samples.find({"kind": body.kind, "status": {"$ne": "rejected"}}).to_list(None)
        try:
            result = await asyncio.to_thread(train, samples, body.kind)
        except TrainingError as e:
            raise HTTPException(400, str(e))
        last = await db.models.find_one({"kind": body.kind}, sort=[("version", -1)])
        version = (last["version"] + 1) if last else 1
        n_labels = len(result["labels"])
        doc = {
            **result,
            "version": version,
            "name": f"{NAMES[body.kind]}{n_labels}_v{version}",
            "created_at": datetime.now(timezone.utc),
        }
        res = await db.models.insert_one(doc)
        doc.pop("weights")
        doc["_id"] = res.inserted_id
        return clean(doc)


@router.get("/latest")
async def latest_manifest():
    """Manifest of the newest model per kind (no weights)."""
    db = get_db()
    out = {}
    for kind in ("static", "dynamic"):
        d = await db.models.find_one({"kind": kind}, {"weights": 0}, sort=[("version", -1)])
        out[kind] = clean(d)
    return out


@router.get("")
async def list_models():
    cur = get_db().models.find({}, {"weights": 0}).sort([("kind", 1), ("version", -1)])
    return [clean(d) for d in await cur.to_list(200)]


@router.get("/{mid}")
async def get_model(mid: str):
    d = await get_db().models.find_one({"_id": oid(mid)})
    if not d:
        raise HTTPException(404, "Model not found")
    return clean(d)


@router.delete("/{mid}")
async def delete_model(mid: str):
    await get_db().models.delete_one({"_id": oid(mid)})
    return {"ok": True}
