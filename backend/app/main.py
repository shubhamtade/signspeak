import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .db import close_db, get_db, init_indexes
from .routers import chat, data, llm, models, practice
from .services.llm import load_llm_settings

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("signspeak")


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        await init_indexes()
        log.info("MongoDB connected, indexes ready")
    except Exception as e:
        log.error("MongoDB not reachable at startup: %s", e)
    yield
    close_db()


app = FastAPI(
    title="SignSpeak API",
    version="1.0.0",
    description="Data collection, model training/serving and LLM assistant for SignSpeak. "
    "Sign recognition itself runs in the browser; no video is ever uploaded.",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (data.router, models.router, llm.router, chat.router, practice.router):
    app.include_router(r, prefix="/api")


@app.get("/api/health")
async def health():
    try:
        await get_db().command("ping")
        mongo = "ok"
    except Exception as e:
        mongo = f"error: {e.__class__.__name__}"
    st = await load_llm_settings() if mongo == "ok" else {"active": "?", "providers": {}}
    active = st["active"]
    return {
        "status": "ok",
        "mongo": mongo,
        "llm_provider": active,
        "llm_model": st["providers"].get(active, {}).get("model"),
    }
