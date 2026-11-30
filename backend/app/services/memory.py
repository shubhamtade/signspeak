"""Chat memory for the SignSpeak assistant.

Three layers, all in MongoDB:
  * messages        – full chat history per conversation (short-term memory)
  * conversations   – rolling `summary` of older turns, refreshed as chats grow
  * memories        – long-term facts about the user, extracted after every
                      exchange and injected into every new conversation
"""
from __future__ import annotations

import json
import logging
import re
from datetime import datetime, timezone

from ..db import get_db
from .llm import chat_completion

log = logging.getLogger("signspeak.memory")

RECENT_TURNS = 12
SUMMARY_EVERY = 10
MAX_MEMORIES_IN_PROMPT = 25

SYSTEM_PROMPT = """You are the SignSpeak assistant, built into an app that recognises \
Indian Sign Language (ISL) fingerspelling and ~100 isolated word signs from a webcam.
You help users learn ISL, explain how to use the app (Setup, Fingerspell, Word signs, \
Conversation, Practice, Contribute, Settings), and help hearing and Deaf people communicate.
Be honest: SignSpeak is a sign *recognition aid* for short messages and learning, not an \
interpreter replacement, and not for medical, legal or emergency interpretation. ISL has \
regional variants; the ISLRTC dictionary is the reference form. When describing a sign, \
describe handshape, location, movement and facial expression step by step, and say when \
you are unsure. Keep answers short and clear, use simple English (or Hindi if the user writes Hindi)."""


def now() -> datetime:
    return datetime.now(timezone.utc)


async def build_context(conversation_id) -> list[dict]:
    db = get_db()
    conv = await db.conversations.find_one({"_id": conversation_id})
    mems = await db.memories.find().sort("updated_at", -1).to_list(MAX_MEMORIES_IN_PROMPT)
    system = SYSTEM_PROMPT
    if mems:
        system += "\n\nWhat you remember about this user (long-term memory):\n" + "\n".join(
            f"- {m['content']}" for m in reversed(mems)
        )
    if conv and conv.get("summary"):
        system += f"\n\nSummary of earlier parts of this conversation:\n{conv['summary']}"
    recent = (
        await db.messages.find({"conversation_id": conversation_id})
        .sort("created_at", -1)
        .to_list(RECENT_TURNS)
    )
    msgs = [{"role": "system", "content": system}]
    msgs += [{"role": m["role"], "content": m["content"]} for m in reversed(recent)]
    return msgs


def _parse_json_list(text: str) -> list[str]:
    m = re.search(r"\[.*\]", text, re.S)
    if not m:
        return []
    try:
        data = json.loads(m.group(0))
    except json.JSONDecodeError:
        return []
    return [str(x).strip() for x in data if isinstance(x, (str, int, float)) and str(x).strip()]


async def update_long_term_memory(conversation_id, user_msg: str, assistant_msg: str) -> None:
    """Extract durable facts from the latest exchange and merge into `memories`."""
    db = get_db()
    try:
        existing = await db.memories.find().sort("updated_at", -1).to_list(50)
        known = "\n".join(f"- {m['content']}" for m in existing) or "(none)"
        prompt = [
            {
                "role": "system",
                "content": "You maintain a long-term memory of a user of a sign-language app. "
                "From the latest exchange, extract NEW durable facts worth remembering "
                "(name, role e.g. Deaf signer/learner/teacher, dominant hand, languages, "
                "signs they struggle with or mastered, goals, preferences). Ignore small talk "
                "and anything already known. Reply ONLY with a JSON array of short strings, "
                "or [] if nothing new.",
            },
            {
                "role": "user",
                "content": f"Already known:\n{known}\n\nUser: {user_msg}\nAssistant: {assistant_msg}",
            },
        ]
        facts = _parse_json_list(await chat_completion(prompt, temperature=0, max_tokens=800))
        known_lower = {m["content"].lower() for m in existing}
        for fact in facts[:5]:
            if fact.lower() in known_lower:
                continue
            await db.memories.insert_one(
                {
                    "content": fact[:300],
                    "source_conversation": conversation_id,
                    "created_at": now(),
                    "updated_at": now(),
                }
            )
    except Exception as e:  # memory must never break chat
        log.warning("memory extraction failed: %s", e)


async def maybe_update_summary(conversation_id) -> None:
    db = get_db()
    try:
        count = await db.messages.count_documents({"conversation_id": conversation_id})
        if count <= RECENT_TURNS or count % SUMMARY_EVERY not in (0, 1):
            return
        conv = await db.conversations.find_one({"_id": conversation_id})
        older = (
            await db.messages.find({"conversation_id": conversation_id})
            .sort("created_at", 1)
            .to_list(count - RECENT_TURNS)
        )
        transcript = "\n".join(f"{m['role']}: {m['content']}" for m in older)[-12000:]
        summary = await chat_completion(
            [
                {
                    "role": "system",
                    "content": "Summarise this conversation history in under 150 words, "
                    "keeping facts, decisions and open questions.",
                },
                {
                    "role": "user",
                    "content": f"Previous summary: {conv.get('summary') or '(none)'}\n\n{transcript}",
                },
            ],
            temperature=0,
            max_tokens=800,
        )
        await db.conversations.update_one({"_id": conversation_id}, {"$set": {"summary": summary}})
    except Exception as e:
        log.warning("summary update failed: %s", e)


async def auto_title(conversation_id, first_msg: str) -> None:
    db = get_db()
    try:
        title = await chat_completion(
            [
                {"role": "system", "content": "Give a 2-5 word title for a chat that starts with this message. Reply with the title only."},
                {"role": "user", "content": first_msg[:500]},
            ],
            temperature=0,
            max_tokens=300,
        )
        title = title.strip().strip('"').strip()[:60] or first_msg[:40]
    except Exception:
        title = first_msg[:40]
    await db.conversations.update_one({"_id": conversation_id}, {"$set": {"title": title}})
