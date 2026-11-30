from typing import Literal, Optional

from pydantic import BaseModel, Field

Point = list[float]


class Frame(BaseModel):
    l: Optional[list[Point]] = None
    r: Optional[list[Point]] = None
    p: Optional[list[Point]] = None
    t: Optional[float] = None  # ms timestamp


class ContributorIn(BaseModel):
    consent_version: str = "v1"
    consent_video: bool = False
    handedness: Literal["right", "left"] = "right"
    age_group: Optional[str] = None
    guardian_consent: bool = False
    deaf_signer: Optional[bool] = None


class SampleIn(BaseModel):
    contributor_id: str
    kind: Literal["static", "dynamic"]
    label: str = Field(min_length=1, max_length=40)
    handedness: Literal["right", "left"] = "right"
    variant: str = "standard"
    device: str = ""
    fps: float = 0
    frames: list[Frame] = Field(min_length=1, max_length=400)
    confidence: Optional[float] = None


class SampleBatch(BaseModel):
    samples: list[SampleIn] = Field(min_length=1, max_length=50)


class ReviewPatch(BaseModel):
    status: Literal["accepted", "rejected", "pending"]
    label: Optional[str] = None


class TrainRequest(BaseModel):
    kind: Literal["static", "dynamic"]


class ProviderConfig(BaseModel):
    label: Optional[str] = None
    base_url: str
    model: str
    api_key: Optional[str] = None  # None/"" = keep existing
    clear_api_key: bool = False
    temperature: float = 0.3
    max_tokens: int = 1024


class LLMSettingsIn(BaseModel):
    active: str
    providers: dict[str, ProviderConfig]


class TestLLMRequest(BaseModel):
    provider: str
    config: Optional[ProviderConfig] = None


class GlossRequest(BaseModel):
    glosses: list[str] = Field(min_length=1, max_length=60)
    language: Literal["en", "hi"] = "en"


class ChatIn(BaseModel):
    content: str = Field(min_length=1, max_length=4000)


class ConversationIn(BaseModel):
    title: Optional[str] = None


class MemoryIn(BaseModel):
    content: str = Field(min_length=1, max_length=300)


class PracticeIn(BaseModel):
    set: str
    target: str
    correct: bool
    predicted: Optional[str] = None
    time_ms: Optional[int] = None
