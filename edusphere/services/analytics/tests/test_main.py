from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)
BODY = {"key": [{"id": "q1", "answer": 1}, {"id": "q2", "answer": 0}, {"id": "q3", "answer": 2}], "answers": {"q1": 1, "q2": 0}}


def test_grades_and_rounds_down(monkeypatch):
    monkeypatch.setenv("PY_SERVICE_KEY", "k")
    assert client.post("/grade", json=BODY, headers={"x-service-key": "k"}).json() == {"score": 66}


def test_auth_and_validation(monkeypatch):
    monkeypatch.setenv("PY_SERVICE_KEY", "k")
    assert client.post("/grade", json=BODY).status_code == 401
    assert client.post("/grade", json={"key": [], "answers": {}}, headers={"x-service-key": "k"}).status_code == 422
    monkeypatch.delenv("PY_SERVICE_KEY")
    assert client.post("/grade", json=BODY).status_code == 503


def test_risk_flags(monkeypatch):
    monkeypatch.setenv("PY_SERVICE_KEY", "k")
    body = {"learners": [{"id": "a", "percent": 0, "failed_attempts": 2, "days_inactive": 9}]}
    flags = client.post("/analytics/at-risk", json=body, headers={"x-service-key": "k"}).json()["flags"]["a"]
    assert len(flags) == 3
