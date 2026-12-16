import json
import httpx
import pytest
from unittest.mock import patch
from app.main import app
from app.services.ai_provider import (
    GroqAIProvider,
    _validate_mcq_items,
)


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def client():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
        yield c


def test_validate_mcq_items_filters_duplicate_questions_and_duplicate_options():
    raw = [
        {
            "questionId": "m-1",
            "questionText": "Which Java keyword ensures visibility of writes across threads?",
            "optionA": "volatile",
            "optionB": "static",
            "optionC": "final",
            "optionD": "transient",
            "correctOption": "A",
            "explanation": "volatile establishes a happens-before relationship for reads and writes.",
            "topic": "Concurrency",
            "difficulty": "Intermediate",
        },
        # Duplicate question text -> must be rejected
        {
            "questionId": "m-dup",
            "questionText": "Which Java keyword ensures visibility of writes across threads?",
            "optionA": "volatile",
            "optionB": "static",
            "optionC": "final",
            "optionD": "transient",
            "correctOption": "A",
            "explanation": "Duplicate question prompt should be skipped cleanly.",
            "topic": "Concurrency",
            "difficulty": "Intermediate",
        },
        # Duplicate options -> must be rejected
        {
            "questionId": "m-dup-opt",
            "questionText": "What is the time complexity of HashMap lookup in average case?",
            "optionA": "O(1)",
            "optionB": "O(1)",
            "optionC": "O(log n)",
            "optionD": "O(n)",
            "correctOption": "A",
            "explanation": "Invalid duplicate option A/B should be dropped.",
            "topic": "Collections",
            "difficulty": "Intermediate",
        },
        # Invalid answer key -> must be rejected
        {
            "questionId": "m-bad-key",
            "questionText": "Which collection in Java preserves insertion order and allows duplicates?",
            "optionA": "ArrayList",
            "optionB": "HashSet",
            "optionC": "TreeMap",
            "optionD": "PriorityQueue",
            "correctOption": "Z",
            "explanation": "Invalid answer key Z must fail validation.",
            "topic": "Collections",
            "difficulty": "Beginner",
        },
    ]

    items = _validate_mcq_items(raw, subject="Java", difficulty="Intermediate", limit=5)
    assert len(items) == 1
    assert items[0].questionId == "m-1"
    assert items[0].correctOption == "A"


@pytest.mark.anyio
async def test_mcq_generate_endpoint_missing_groq_key_returns_503(client):
    with patch("app.services.ai_provider.settings.AI_PROVIDER", "groq"), \
         patch("app.services.ai_provider.settings.GROQ_API_KEY", "your_groq_api_key"):
        res = await client.post(
            "/api/v1/mcq/generate",
            json={
                "subject": "Python",
                "difficulty": "Intermediate",
                "numberOfQuestions": 5,
                "topic": "Decorators",
            },
        )
        assert res.status_code == 503
        assert "GROQ_API_KEY is missing" in res.json()["detail"]


@pytest.mark.anyio
async def test_mcq_generate_endpoint_with_mock_provider(client):
    with patch("app.services.ai_provider.settings.AI_PROVIDER", "mock"):
        res = await client.post(
            "/api/v1/mcq/generate",
            json={
                "subject": "Operating Systems",
                "difficulty": "Beginner",
                "numberOfQuestions": 5,
                "topic": "Paging",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "success"
        assert body["subject"] == "Operating Systems"
        assert body["count"] == 5
        assert len(body["questions"]) == 5
        for q in body["questions"]:
            assert q["correctOption"] in ("A", "B", "C", "D")
            assert len({q["optionA"], q["optionB"], q["optionC"], q["optionD"]}) == 4
            assert len(q["explanation"]) >= 10


@pytest.mark.anyio
async def test_groq_provider_generates_mcqs_from_structured_json():
    mcq_payload = {
        "questions": [
            {
                "questionId": "mcq-py-1",
                "questionText": "Why is the Global Interpreter Lock (GIL) relevant for CPU-bound threads in CPython?",
                "optionA": "It allows multiple Python bytecode threads to run simultaneously on separate cores",
                "optionB": "It ensures only one thread executes Python bytecode at a time in a single process",
                "optionC": "It disables garbage collection permanently",
                "optionD": "It automatically converts threads into OS processes",
                "correctOption": "B",
                "explanation": "In CPython, the GIL serializes bytecode execution per process, so CPU-bound workloads benefit from multiprocessing.",
                "topic": "GIL & Concurrency",
                "difficulty": "Intermediate",
            }
        ]
    }

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": json.dumps(mcq_payload)}}]},
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as mock_client:
        provider = GroqAIProvider(api_key="gsk_test_key_valid_12345", client=mock_client)
        mcqs = await provider.generate_mcqs(
            subject="Python",
            difficulty="Intermediate",
            number_of_questions=1,
            topic="GIL",
        )
        assert len(mcqs) == 1
        assert mcqs[0].correctOption == "B"
        assert "CPython" in mcqs[0].explanation
