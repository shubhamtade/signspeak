from datetime import datetime, timezone

from fastapi import APIRouter

from ..db import get_db
from ..schemas import PracticeIn

router = APIRouter(prefix="/practice", tags=["practice"])


@router.post("")
async def log_attempt(body: PracticeIn):
    await get_db().practice.insert_one({**body.model_dump(), "created_at": datetime.now(timezone.utc)})
    return {"ok": True}


@router.get("/stats")
async def practice_stats():
    rows = await get_db().practice.aggregate(
        [
            {"$group": {"_id": "$target", "attempts": {"$sum": 1},
                        "correct": {"$sum": {"$cond": ["$correct", 1, 0]}}}},
            {"$sort": {"_id": 1}},
        ]
    ).to_list(None)
    total = sum(r["attempts"] for r in rows)
    correct = sum(r["correct"] for r in rows)
    return {
        "total": total,
        "correct": correct,
        "accuracy": round(correct / total, 3) if total else None,
        "per_target": [{"target": r["_id"], "attempts": r["attempts"], "correct": r["correct"]} for r in rows],
    }


@router.delete("")
async def reset_practice():
    res = await get_db().practice.delete_many({})
    return {"deleted": res.deleted_count}
