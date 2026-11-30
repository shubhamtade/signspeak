"""Provider-agnostic LLM client.

NVIDIA NIM, Ollama (>=0.1.24 exposes /v1) and vLLM all implement the OpenAI
chat-completions API, so one client covers all three. The active provider and
its config live in MongoDB (collection `settings`, _id "llm") and are edited
from the frontend Settings page.
"""
from __future__ import annotations

import copy

import httpx
from fastapi import HTTPException

from ..config import PROVIDER_PRESETS, get_settings
from ..db import get_db

SETTINGS_ID = "llm"


def _defaults() -> dict:
    s = get_settings()
    active = s.default_llm_provider if s.default_llm_provider in PROVIDER_PRESETS else "nvidia"
    return {"active": active, "providers": copy.deepcopy(PROVIDER_PRESETS)}


async def load_llm_settings() -> dict:
    doc = await get_db().settings.find_one({"_id": SETTINGS_ID})
    base = _defaults()
    if doc:
        base["active"] = doc.get("active", base["active"])
        for name, cfg in (doc.get("providers") or {}).items():
            base["providers"].setdefault(name, {}).update(cfg)
    return base


async def save_llm_settings(data: dict) -> dict:
    await get_db().settings.update_one(
        {"_id": SETTINGS_ID},
        {"$set": {"active": data["active"], "providers": data["providers"]}},
        upsert=True,
    )
    return await load_llm_settings()


def resolve_key(provider: str, cfg: dict) -> str:
    key = (cfg.get("api_key") or "").strip()
    if not key and provider == "nvidia":
        key = get_settings().nvidia_api_key
    return key


def mask(key: str) -> str:
    if not key:
        return ""
    return key[:6] + "…" + key[-4:] if len(key) > 12 else "••••"


def public_view(settings: dict) -> dict:
    """Settings safe to send to the browser (keys masked)."""
    out = copy.deepcopy(settings)
    for name, cfg in out["providers"].items():
        stored = cfg.get("api_key") or ""
        cfg["api_key"] = ""
        cfg["api_key_set"] = bool(stored)
        cfg["api_key_masked"] = mask(stored)
        cfg["uses_env_key"] = name == "nvidia" and not stored and bool(get_settings().nvidia_api_key)
    return out


async def _active_cfg(provider: str | None = None) -> tuple[str, dict]:
    st = await load_llm_settings()
    name = provider or st["active"]
    cfg = st["providers"].get(name)
    if not cfg:
        raise HTTPException(400, f"Unknown LLM provider '{name}'")
    return name, cfg


def _headers(provider: str, cfg: dict) -> dict:
    h = {"Content-Type": "application/json"}
    key = resolve_key(provider, cfg)
    if key:
        h["Authorization"] = f"Bearer {key}"
    return h


async def chat_completion(
    messages: list[dict],
    *,
    provider: str | None = None,
    cfg_override: dict | None = None,
    temperature: float | None = None,
    max_tokens: int | None = None,
) -> str:
    name, cfg = await _active_cfg(provider)
    if cfg_override:
        cfg = {**cfg, **{k: v for k, v in cfg_override.items() if v not in (None, "")}}
    url = cfg["base_url"].rstrip("/") + "/chat/completions"
    body = {
        "model": cfg["model"],
        "messages": messages,
        "temperature": cfg.get("temperature", 0.3) if temperature is None else temperature,
        # Provider max_tokens is a floor: reasoning models spend tokens thinking before answering.
        "max_tokens": max(int(cfg.get("max_tokens", 2048)), max_tokens or 0),
        "stream": False,
    }
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(120, connect=10)) as client:
            r = await client.post(url, json=body, headers=_headers(name, cfg))
    except httpx.HTTPError as e:
        raise HTTPException(502, f"Cannot reach {name} at {cfg['base_url']}: {e.__class__.__name__}")
    if r.status_code >= 400:
        raise HTTPException(502, f"{name} returned {r.status_code}: {r.text[:300]}")
    data = r.json()
    try:
        msg = data["choices"][0]["message"]
    except (KeyError, IndexError):
        raise HTTPException(502, f"Unexpected response from {name}: {str(data)[:300]}")
    content = strip_thinking(msg.get("content") or "")
    if not content and (msg.get("reasoning_content") or msg.get("reasoning")):
        raise HTTPException(
            502,
            f"{cfg['model']} spent all {body['max_tokens']} tokens reasoning and returned no answer. "
            "Increase Max tokens in Settings or choose a non-reasoning model.",
        )
    return content


def strip_thinking(text: str) -> str:
    """Remove <think>…</think> blocks that reasoning models (Qwen, DeepSeek, Nemotron) emit."""
    import re

    text = re.sub(r"<think>.*?</think>", "", text, flags=re.S)
    if "</think>" in text:  # opening tag cut off
        text = text.split("</think>", 1)[1]
    return text.strip()


async def list_models(provider: str, cfg_override: dict | None = None) -> list[str]:
    _, cfg = await _active_cfg(provider)
    if cfg_override:
        cfg = {**cfg, **{k: v for k, v in cfg_override.items() if v not in (None, "")}}
    url = cfg["base_url"].rstrip("/") + "/models"
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            r = await client.get(url, headers=_headers(provider, cfg))
    except httpx.HTTPError as e:
        raise HTTPException(502, f"Cannot reach {provider}: {e.__class__.__name__}")
    if r.status_code >= 400:
        raise HTTPException(502, f"{provider} returned {r.status_code}: {r.text[:200]}")
    return sorted(m.get("id", "") for m in r.json().get("data", []) if m.get("id"))
