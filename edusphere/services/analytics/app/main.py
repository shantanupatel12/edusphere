"""Deterministic grading and transparent at-risk rules. Holds no records of its own."""
import hmac
import os

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field


class KeyItem(BaseModel):
    id: str = Field(min_length=1, max_length=40)
    answer: int = Field(ge=0, le=20)


class GradeRequest(BaseModel):
    key: list[KeyItem] = Field(min_length=1, max_length=100)
    answers: dict[str, int]


class Learner(BaseModel):
    id: str
    percent: int = Field(ge=0, le=100)
    failed_attempts: int = Field(ge=0)
    days_inactive: int = Field(ge=0)


class RiskRequest(BaseModel):
    learners: list[Learner] = Field(max_length=1000)


def score(key: list[KeyItem], answers: dict[str, int]) -> int:
    correct = sum(1 for item in key if answers.get(item.id) == item.answer)
    return correct * 100 // len(key)


def risk_flags(s: Learner) -> list[str]:
    flags = []
    if s.days_inactive >= 7 and s.percent < 100:
        flags.append("Inactive for 7+ days")
    if s.failed_attempts >= 2:
        flags.append("Failed the assessment twice or more")
    if s.days_inactive >= 3 and s.percent < 25:
        flags.append("Barely started")
    return flags


def require_key(x_service_key: str = Header(default="")) -> None:
    expected = os.getenv("PY_SERVICE_KEY", "")
    if not expected:
        raise HTTPException(503, "Service key is not configured")
    if not hmac.compare_digest(x_service_key.encode(), expected.encode()):
        raise HTTPException(401, "Invalid service key")


app = FastAPI(title="EduSphere analytics", version="1.0.0")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/grade", dependencies=[Depends(require_key)])
def grade(body: GradeRequest):
    return {"score": score(body.key, body.answers)}


@app.post("/analytics/at-risk", dependencies=[Depends(require_key)])
def at_risk(body: RiskRequest):
    return {"flags": {s.id: risk_flags(s) for s in body.learners}}
