"""LLM provider settings (NVIDIA / Ollama / vLLM) + gloss-to-sentence."""
from fastapi import APIRouter, HTTPException

from ..config import PROVIDER_PRESETS
from ..schemas import GlossRequest, LLMSettingsIn, TestLLMRequest
from ..services import llm

router = APIRouter(prefix="/llm", tags=["llm"])


@router.get("/settings")
async def get_settings():
    return llm.public_view(await llm.load_llm_settings())


@router.put("/settings")
async def put_settings(body: LLMSettingsIn):
    if body.active not in body.providers:
        raise HTTPException(400, "Active provider must be one of the configured providers")
    current = await llm.load_llm_settings()
    providers = {}
    for name, cfg in body.providers.items():
        old = current["providers"].get(name, {})
        new = cfg.model_dump(exclude={"clear_api_key"})
        if cfg.clear_api_key:
            new["api_key"] = ""
        elif not cfg.api_key:
            new["api_key"] = old.get("api_key", "")  # keep existing secret
        new["label"] = cfg.label or old.get("label") or name
        new["base_url"] = new["base_url"].strip().rstrip("/")
        providers[name] = new
    saved = await llm.save_llm_settings({"active": body.active, "providers": providers})
    return llm.public_view(saved)


@router.post("/settings/reset")
async def reset_settings():
    saved = await llm.save_llm_settings({"active": "nvidia", "providers": PROVIDER_PRESETS})
    return llm.public_view(saved)


def _override(body: TestLLMRequest) -> dict | None:
    if not body.config:
        return None
    return body.config.model_dump(exclude={"clear_api_key", "label"})


@router.post("/test")
async def test_provider(body: TestLLMRequest):
    reply = await llm.chat_completion(
        [{"role": "user", "content": "Reply with exactly: SignSpeak OK"}],
        provider=body.provider, cfg_override=_override(body), max_tokens=400, temperature=0,
    )
    return {"ok": True, "reply": reply}


@router.post("/models")
async def provider_models(body: TestLLMRequest):
    return {"models": await llm.list_models(body.provider, _override(body))}


GLOSS_PROMPT = """You convert Indian Sign Language (ISL) glosses into one natural {lang} sentence.
ISL word order is often Subject-Object-Verb, questions words come at the end, and tense is \
shown by time signs. Keep the meaning exactly; do not add information that is not in the glosses.
Reply with the sentence only."""


@router.post("/gloss")
async def gloss_to_sentence(body: GlossRequest):
    lang = "Hindi (Devanagari)" if body.language == "hi" else "English"
    sentence = await llm.chat_completion(
        [
            {"role": "system", "content": GLOSS_PROMPT.format(lang=lang)},
            {"role": "user", "content": " ".join(g.upper() for g in body.glosses)},
        ],
        temperature=0.1, max_tokens=600,
    )
    return {"sentence": sentence.strip().strip('"'), "glosses": body.glosses}
