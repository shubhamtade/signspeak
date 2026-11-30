from typing import Any

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from .config import get_settings

_client: AsyncIOMotorClient | None = None


def get_db() -> AsyncIOMotorDatabase:
    global _client
    if _client is None:
        s = get_settings()
        _client = AsyncIOMotorClient(s.mongo_uri, serverSelectionTimeoutMS=3000)
    return _client[get_settings().mongo_db]


async def init_indexes() -> None:
    db = get_db()
    await db.samples.create_index([("kind", 1), ("label", 1)])
    await db.samples.create_index("contributor_id")
    await db.samples.create_index("status")
    await db.models.create_index([("kind", 1), ("version", -1)])
    await db.messages.create_index([("conversation_id", 1), ("created_at", 1)])
    await db.conversations.create_index("updated_at")
    await db.practice.create_index("created_at")


def close_db() -> None:
    global _client
    if _client is not None:
        _client.close()
        _client = None


def oid(value: str) -> ObjectId:
    from fastapi import HTTPException

    try:
        return ObjectId(value)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid id")


def clean(doc: dict[str, Any] | None) -> dict[str, Any] | None:
    """Convert Mongo ObjectIds to strings so documents are JSON-safe."""
    if doc is None:
        return None
    out = {}
    for k, v in doc.items():
        if isinstance(v, ObjectId):
            v = str(v)
        out["id" if k == "_id" else k] = v
    return out
