import json
import pytest
import httpx
from unittest.mock import patch
from app.main import app
from app.services.ai_provider import (
    GroqAIProvider,
    GeminiAIProvider,
    MockAIProvider,
    AIProviderConfigurationError,
    AIProviderAuthError,
    AIProviderRateLimitError,
    AIProviderError,
)
from app.config.settings import Settings


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def client():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
        yield c


@pytest.mark.anyio
async def test_health_endpoint_is_liveness_only(client):
    response = await client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "UP"
    assert "uptimeSeconds" in data


@pytest.mark.anyio
async def test_ready_endpoint_returns_503_when_groq_key_missing_and_200_when_configured(client):
    with patch("app.routes.health.settings.AI_PROVIDER", "groq"), \
         patch("app.routes.health.settings.GROQ_API_KEY", "your_groq_api_key"):
        res = await client.get("/ready")
        assert res.status_code == 503
        data = res.json()
        assert data["status"] == "NOT_READY"
        assert data["ready"] is False
        assert data["configured"] is False
        assert "GROQ_API_KEY is missing" in data["configError"]
        assert "your_groq_api_key" not in json.dumps(data)

    with patch("app.routes.health.settings.AI_PROVIDER", "groq"), \
         patch("app.routes.health.settings.GROQ_API_KEY", "gsk_test_secret_123"):
        res = await client.get("/ready")
        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "READY"
        assert data["ready"] is True
        assert data["configured"] is True
        assert data["connectivityChecked"] is False
        assert data["reachable"] is None
        assert "gsk_test_secret_123" not in json.dumps(data)


@pytest.mark.anyio
async def test_root_endpoint(client):
    response = await client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ONLINE"
    assert "/health" in data["endpoints"]["health"]


@pytest.mark.anyio
async def test_missing_groq_api_key_returns_clear_configuration_error(client):
    with patch("app.services.ai_provider.settings.AI_PROVIDER", "groq"), \
         patch("app.services.ai_provider.settings.GROQ_API_KEY", "your_groq_api_key"):
        gen_res = await client.post("/api/v1/questions/generate", json={
            "technology": "Java",
            "difficulty": "Intermediate",
            "interviewType": "Technical",
            "numberOfQuestions": 3
        })
        assert gen_res.status_code == 503
        assert "GROQ_API_KEY is missing in your ai-service/.env file." in gen_res.json()["detail"]

        eval_res = await client.post("/api/v1/evaluation/evaluate", json={
            "question": "Explain JVM memory areas.",
            "expectedConcepts": ["heap", "stack"],
            "studentAnswer": "Heap stores objects and stack stores frames.",
            "technology": "Java"
        })
        assert eval_res.status_code == 503
        assert "GROQ_API_KEY is missing in your ai-service/.env file." in eval_res.json()["detail"]


@pytest.mark.anyio
async def test_groq_provider_rejects_missing_or_placeholder_key():
    for bad_key in ["", "   ", "your_groq_api_key", None]:
        with pytest.raises(AIProviderConfigurationError) as exc_info:
            GroqAIProvider(api_key=bad_key)
        assert "GROQ_API_KEY is missing in your ai-service/.env file." in str(exc_info.value)


@pytest.mark.anyio
async def test_groq_provider_generates_java_questions_matching_difficulty():
    groq_payload = {
        "questions": [
            {
                "questionId": "q-java-1",
                "questionText": "How does Java's HashMap resolve hash collisions internally, and what changed in Java 8?",
                "topic": "Collections & HashMap",
                "difficulty": "Intermediate",
                "expectedConcepts": ["hashCode", "equals", "buckets", "red-black tree"],
                "sampleIdealAnswer": "HashMap maps keys via hashCode into buckets and chains collisions, treeifying buckets above 8 nodes in Java 8."
            },
            {
                "questionId": "q-java-2",
                "questionText": "What is the difference between volatile and synchronized in the Java Memory Model?",
                "topic": "Concurrency",
                "difficulty": "Intermediate",
                "expectedConcepts": ["visibility", "atomicity", "happens-before", "monitor lock"],
                "sampleIdealAnswer": "volatile guarantees cross-thread visibility, while synchronized provides both mutual exclusion and visibility."
            }
        ]
    }

    def handler(request: httpx.Request):
        assert request.url == httpx.URL("https://api.groq.com/openai/v1/chat/completions")
        assert request.headers["Authorization"] == "Bearer gsk_test_valid_123"
        return httpx.Response(200, json={
            "choices": [{"message": {"content": json.dumps(groq_payload)}}]
        })

    mock_client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    provider = GroqAIProvider(api_key="gsk_test_valid_123", model_name="llama-3.3-70b-versatile", client=mock_client)

    questions = await provider.generate_questions("Java", "Intermediate", "Technical", 2)
    assert len(questions) == 2
    assert questions[0].difficulty == "Intermediate"
    assert len(questions[0].questionText) >= 15
    assert "HashMap" in questions[0].questionText
    assert len(questions[0].expectedConcepts) >= 3
    assert questions[0].questionText != questions[1].questionText


@pytest.mark.anyio
async def test_groq_provider_generates_python_questions_and_deduplicates():
    groq_payload = {
        "questions": [
            {
                "questionId": "q-py-1",
                "questionText": "What is mutability in Python? Explain the difference between mutable and immutable objects with examples.",
                "topic": "Data Model & Mutability",
                "difficulty": "Beginner",
                "expectedConcepts": ["list", "tuple", "in-place", "reassignment"],
                "sampleIdealAnswer": "Mutable types like lists can change in-place while immutable types like tuples cannot."
            },
            {
                "questionId": "q-py-dup",
                "questionText": "What is mutability in Python? Explain the difference between mutable and immutable objects with examples.",
                "topic": "Duplicate",
                "difficulty": "Beginner",
                "expectedConcepts": ["list"],
                "sampleIdealAnswer": "Duplicate"
            },
            {
                "questionId": "q-py-2",
                "questionText": "How do Python lists differ from tuples in terms of syntax, mutability, and common use cases?",
                "topic": "Built-in Collections",
                "difficulty": "Beginner",
                "expectedConcepts": ["ordered", "mutable", "immutable", "hashable"],
                "sampleIdealAnswer": "Lists use square brackets and are mutable; tuples use parentheses and are immutable."
            }
        ]
    }

    def handler(request: httpx.Request):
        return httpx.Response(200, json={
            "choices": [{"message": {"content": json.dumps(groq_payload)}}]
        })

    mock_client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    provider = GroqAIProvider(api_key="gsk_test_valid_123", client=mock_client)

    questions = await provider.generate_questions("Python", "Beginner", "Technical", 2)
    assert len(questions) == 2
    assert questions[0].difficulty == "Beginner"
    assert questions[1].difficulty == "Beginner"
    assert len({q.questionText for q in questions}) == 2


@pytest.mark.anyio
async def test_groq_provider_evaluates_answer_with_real_feedback():
    eval_payload = {
        "score": 84,
        "correctness": 88,
        "relevance": 90,
        "completeness": 75,
        "strengths": ["Accurately explained mutable vs immutable semantics"],
        "weaknesses": ["Did not mention dictionary key hashability"],
        "matchedConcepts": ["list", "tuple", "in-place"],
        "missingConcepts": ["hashable"],
        "improvements": ["Mention why immutable objects can serve as dictionary keys."],
        "modelAnswer": "Mutable objects like list and dict can be modified in-place, whereas immutable objects like str and tuple cannot.",
        "explanation": "Solid foundational explanation; minor deduction for omitting hashability implications."
    }

    def handler(request: httpx.Request):
        return httpx.Response(200, json={
            "choices": [{"message": {"content": json.dumps(eval_payload)}}]
        })

    mock_client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    provider = GroqAIProvider(api_key="gsk_test_valid_123", client=mock_client)

    result = await provider.evaluate_answer(
        question="What is mutability in Python?",
        expected_concepts=["list", "tuple", "in-place", "hashable"],
        student_answer="Lists are mutable and can change in-place while tuples are immutable.",
        technology="Python"
    )
    assert result.score == 84
    assert result.correctness == 88
    assert result.relevance == 90
    assert result.completeness == 75
    assert result.provider == "groq"
    assert len(result.strengths) == 1
    assert len(result.weaknesses) == 1
    assert "hashable" in result.missingConcepts
    assert result.modelAnswer.startswith("Mutable objects")


@pytest.mark.anyio
async def test_groq_api_failures_raise_errors_without_mock_fallback():
    def auth_fail_handler(request: httpx.Request):
        return httpx.Response(401, json={"error": {"message": "Invalid API Key"}})

    auth_provider = GroqAIProvider(
        api_key="gsk_invalid",
        client=httpx.AsyncClient(transport=httpx.MockTransport(auth_fail_handler))
    )
    with pytest.raises(AIProviderAuthError):
        await auth_provider.generate_questions("Java", "Intermediate", "Technical", 2)

    def rate_limit_handler(request: httpx.Request):
        return httpx.Response(429, json={"error": {"message": "Rate limit reached"}})

    rate_provider = GroqAIProvider(
        api_key="gsk_rate_limited",
        client=httpx.AsyncClient(transport=httpx.MockTransport(rate_limit_handler))
    )
    with pytest.raises(AIProviderRateLimitError):
        await rate_provider.evaluate_answer("Q?", ["a"], "ans", "Java")

    def server_err_handler(request: httpx.Request):
        return httpx.Response(503, json={"error": {"message": "Upstream overloaded"}})

    err_provider = GroqAIProvider(
        api_key="gsk_valid",
        client=httpx.AsyncClient(transport=httpx.MockTransport(server_err_handler))
    )
    with pytest.raises(AIProviderError):
        await err_provider.generate_questions("Python", "Beginner", "Technical", 2)


@pytest.mark.anyio
async def test_routes_return_proper_error_codes_on_groq_failure(client):
    class FailingProvider:
        async def generate_questions(self, **kwargs):
            raise AIProviderRateLimitError("Groq API rate limit exceeded.")

        async def evaluate_answer(self, **kwargs):
            raise AIProviderAuthError("Invalid GROQ_API_KEY.")

    with patch("app.services.question_service.get_ai_provider", return_value=FailingProvider()):
        res = await client.post("/api/v1/questions/generate", json={
            "technology": "Java",
            "difficulty": "Intermediate",
            "interviewType": "Technical",
            "numberOfQuestions": 3
        })
        assert res.status_code == 429
        assert "rate limit" in res.json()["detail"].lower()

    with patch("app.services.evaluation_service.get_ai_provider", return_value=FailingProvider()):
        res = await client.post("/api/v1/evaluation/evaluate", json={
            "question": "What is polymorphism?",
            "expectedConcepts": ["inheritance"],
            "studentAnswer": "Many forms",
            "technology": "Java"
        })
        assert res.status_code == 502
        assert "Invalid GROQ_API_KEY" in res.json()["detail"]


@pytest.mark.anyio
async def test_evaluate_invalid_request(client):
    payload = {
        "question": "",
        "expectedConcepts": ["useState"],
        "studentAnswer": "answer",
        "technology": "React"
    }
    response = await client.post("/api/v1/evaluation/evaluate", json=payload)
    assert response.status_code in [400, 422]


@pytest.mark.anyio
async def test_gemini_provider_fails_on_error_without_mock_fallback():
    def handler(request: httpx.Request):
        return httpx.Response(401, json={"error": {"message": "API key not valid"}})

    mock_client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    provider = GeminiAIProvider(api_key="INVALID_TEST_KEY", model_name="gemini-1.5-flash", client=mock_client)

    with pytest.raises(RuntimeError) as exc_info:
        await provider.generate_questions("Java", "Intermediate", "Technical", 2)
    assert "Gemini API returned HTTP 401" in str(exc_info.value)


def test_production_mode_rejects_mock_demo_and_missing_groq_key():
    with pytest.raises(ValueError) as exc1:
        Settings(ENVIRONMENT="production", AI_PROVIDER="mock")
    assert "AI_PROVIDER cannot be 'mock' in production" in str(exc1.value)

    with pytest.raises(ValueError) as exc2:
        Settings(ENVIRONMENT="production", AI_PROVIDER="groq", GROQ_API_KEY="gsk_valid", DEMO_MODE=True)
    assert "DEMO_MODE cannot be enabled in production" in str(exc2.value)

    with pytest.raises(ValueError) as exc3:
        Settings(ENVIRONMENT="production", AI_PROVIDER="groq", GROQ_API_KEY="your_groq_api_key")
    assert "GROQ_API_KEY is missing or invalid" in str(exc3.value)


def test_evaluation_response_rejects_scores_outside_0_to_100():
    from app.models.evaluation import EvaluationResponse
    from pydantic import ValidationError

    valid_payload = {
        "score": 85,
        "correctness": 90,
        "relevance": 85,
        "completeness": 80,
        "modelAnswer": "Benchmark answer"
    }

    with pytest.raises(ValidationError):
        EvaluationResponse.model_validate({**valid_payload, "score": -15})

    with pytest.raises(ValidationError):
        EvaluationResponse.model_validate({**valid_payload, "score": 125})

    with pytest.raises(ValidationError):
        EvaluationResponse.model_validate({**valid_payload, "correctness": -5})
