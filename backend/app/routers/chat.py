"""SignSpeak assistant chat with persistent short- and long-term memory."""
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, HTTPException

from ..db import clean, get_db, oid
from ..schemas import ChatIn, ConversationIn, MemoryIn
from ..services import memory
from ..services.llm import chat_completion

router = APIRouter(tags=["chat"])


def now():
    return datetime.now(timezone.utc)


@router.get("/conversations")
async def list_conversations():
    cur = get_db().conversations.find().sort("updated_at", -1).limit(100)
    return [clean(c) for c in await cur.to_list(100)]


@router.post("/conversations")
async def create_conversation(body: ConversationIn):
    doc = {"title": body.title or "New chat", "summary": "", "created_at": now(), "updated_at": now()}
    res = await get_db().conversations.insert_one(doc)
    doc["_id"] = res.inserted_id
    return clean(doc)


@router.get("/conversations/{cid}")
async def get_conversation(cid: str):
    db = get_db()
    conv = await db.conversations.find_one({"_id": oid(cid)})
    if not conv:
        raise HTTPException(404, "Conversation not found")
    msgs = await db.messages.find({"conversation_id": conv["_id"]}).sort("created_at", 1).to_list(None)
    return {**clean(conv), "messages": [clean(m) for m in msgs]}


@router.delete("/conversations/{cid}")
async def delete_conversation(cid: str):
    db = get_db()
    _id = oid(cid)
    await db.messages.delete_many({"conversation_id": _id})
    await db.conversations.delete_one({"_id": _id})
    return {"ok": True}


@router.post("/conversations/{cid}/messages")
async def send_message(cid: str, body: ChatIn, bg: BackgroundTasks):
    db = get_db()
    _id = oid(cid)
    conv = await db.conversations.find_one({"_id": _id})
    if not conv:
        raise HTTPException(404, "Conversation not found")
    first = await db.messages.count_documents({"conversation_id": _id}) == 0
    user_doc = {"conversation_id": _id, "role": "user", "content": body.content, "created_at": now()}
    await db.messages.insert_one(user_doc)
    try:
        reply = await chat_completion(await memory.build_context(_id))
    except HTTPException:
        await db.messages.delete_one({"_id": user_doc["_id"]})
        raise
    bot_doc = {"conversation_id": _id, "role": "assistant", "content": reply, "created_at": now()}
    await db.messages.insert_one(bot_doc)
    await db.conversations.update_one({"_id": _id}, {"$set": {"updated_at": now()}})

    # memory upkeep runs after the response is sent
    bg.add_task(memory.update_long_term_memory, _id, body.content, reply)
    bg.add_task(memory.maybe_update_summary, _id)
    if first:
        bg.add_task(memory.auto_title, _id, body.content)
    return {"user": clean(user_doc), "assistant": clean(bot_doc)}


# ---- long-term memory management ----

@router.get("/memories")
async def list_memories():
    cur = get_db().memories.find().sort("updated_at", -1)
    return [clean(m) for m in await cur.to_list(500)]


@router.post("/memories")
async def add_memory(body: MemoryIn):
    doc = {"content": body.content, "source_conversation": None, "created_at": now(), "updated_at": now()}
    res = await get_db().memories.insert_one(doc)
    doc["_id"] = res.inserted_id
    return clean(doc)


@router.delete("/memories/{mid}")
async def delete_memory(mid: str):
    await get_db().memories.delete_one({"_id": oid(mid)})
    return {"ok": True}


@router.delete("/memories")
async def clear_memories():
    res = await get_db().memories.delete_many({})
    return {"deleted": res.deleted_count}


@router.post("/chat/quick")
async def quick_ask(body: ChatIn):
    """Stateless one-off question (used by Practice 'How do I sign this?')."""
    reply = await chat_completion(
        [{"role": "system", "content": memory.SYSTEM_PROMPT}, {"role": "user", "content": body.content}],
        max_tokens=400,
    )
    return {"reply": reply}
