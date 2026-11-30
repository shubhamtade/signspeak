from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")

    mongo_uri: str = "mongodb://localhost:27017"
    mongo_db: str = "signspeak"
    nvidia_api_key: str = ""
    default_llm_provider: str = "nvidia"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


# Presets for OpenAI-compatible providers. All three speak /v1/chat/completions.
PROVIDER_PRESETS: dict[str, dict] = {
    "nvidia": {
        "label": "NVIDIA NIM (cloud)",
        "base_url": "https://integrate.api.nvidia.com/v1",
        "model": "nvidia/nemotron-3.5-lightning-30b-a3b",
        "api_key": "",  # empty -> falls back to NVIDIA_API_KEY from .env
        "temperature": 0.3,
        "max_tokens": 2048,
    },
    "ollama": {
        "label": "Ollama (local)",
        "base_url": "http://localhost:11434/v1",
        "model": "llama3.2",
        "api_key": "",
        "temperature": 0.3,
        "max_tokens": 2048,
    },
    "vllm": {
        "label": "vLLM (self-hosted)",
        "base_url": "http://localhost:8000/v1",
        "model": "meta-llama/Llama-3.1-8B-Instruct",
        "api_key": "",
        "temperature": 0.3,
        "max_tokens": 2048,
    },
}
