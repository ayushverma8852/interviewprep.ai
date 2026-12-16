import json
from unittest.mock import patch
import httpx
from fastapi.testclient import TestClient

from app.main import app
from app.config.settings import settings
from app.services.analysis_service import AnswerAnalysisService

client = TestClient(app)


def test_analysis_rejects_empty_and_whitespace_text():
    res1 = client.post("/api/v1/analysis/ai-content", json={"text": "   \n  "})
    assert res1.status_code == 422

    res2 = client.post("/api/v1/analysis/full", json={"text": ""})
    assert res2.status_code == 422


def test_ai_content_very_short_answer_returns_insufficient_evidence():
    res = client.post(
        "/api/v1/analysis/ai-content",
        json={"text": "HashMap stores keys in buckets using hashCode and equals."},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["insufficientEvidence"] is True
    assert body["confidenceLevel"] == "Insufficient Evidence"
    assert body["estimatedAiPatternScore"] is None
    assert body["estimatedAiLikelihood"] is None
    assert body["estimatedHumanWriting"] is None
    assert "insufficient" in body["interpretation"].lower() or "too short" in body["interpretation"].lower()
    assert "never claims 100% accuracy" in body["disclaimer"].lower()


def test_ai_content_personal_human_technical_answer_scores_low_pattern_score():
    human_prose = (
        "When we migrated our billing API last spring, our latency spiked because every checkout thread opened a new database connection. "
        "I profiled the JVM heap and thread dumps with VisualVM, then tightened HikariCP pool bounds to 15 per pod! "
        "It's tempting to just bump timeouts, right? That didn't solve queue saturation at all—instead, adding bounded retries cut tail errors by 70%."
    )
    res = client.post("/api/v1/analysis/full", json={"text": human_prose, "includeQuality": False})
    assert res.status_code == 200
    body = res.json()
    ai = body["aiContent"]
    wp = body["writingPatterns"]

    assert ai["insufficientEvidence"] is False
    assert ai["estimatedAiPatternScore"] < 40
    assert ai["confidenceLevel"] == "Low"
    assert "personal context" in wp["personalExamplesAndReasoning"].lower()
    assert "writingConsistency" in wp


def test_ai_content_formulaic_text_with_repeated_phrases_reports_patterns_and_consistency():
    formulaic = (
        "In today's modern software systems, exception handling plays a crucial role in building robust and scalable applications. "
        "Furthermore, engineering teams utilize structured error propagation to handle runtime faults cleanly and predictably. "
        "Additionally, engineering teams must avoid swallowing checked exceptions because doing so complicates root-cause debugging. "
        "Moreover, engineering teams can leverage custom domain exceptions to improve clarity across service boundaries. "
        "In conclusion, consistent error propagation ensures predictable behavior across maintainable backend applications."
    )
    res = client.post("/api/v1/analysis/full", json={"text": formulaic, "includeQuality": False})
    assert res.status_code == 200
    body = res.json()
    ai = body["aiContent"]
    wp = body["writingPatterns"]

    assert ai["insufficientEvidence"] is False
    assert ai["estimatedAiPatternScore"] >= 60
    assert ai["estimatedAiPatternScore"] <= 92
    assert ai["confidenceLevel"] in {"Low", "Moderate"}
    assert "engineering teams" in ai["repeatedPhrases"]
    assert ai["genericFormalExpressionsDetected"] is True
    assert "writingConsistency" in wp
    assert "heuristic" in ai["methodologyNote"].lower()


def test_long_answer_selects_distributed_passages_across_start_middle_and_end(monkeypatch):
    monkeypatch.setattr(settings, "PLAGIARISM_PROVIDER", "serper")
    monkeypatch.setattr(settings, "SERPER_API_KEY", "test-serper-key")

    sentences = [
        f"Unique technical sentence number {i} describes distributed cache invalidation metrics in service node {i}."
        for i in range(1, 13)
    ]
    sentences[0] = "Spring Boot auto-configuration loads application beans dynamically based on active classpath jars."
    sentences[11] = "Distributed transaction coordinators balance two-phase commit overhead against eventual consistency SLAs."
    long_text = " ".join(sentences)

    queried = []

    async def fake_query(client_arg, provider, query):
        queried.append(query)
        if "Spring Boot auto-configuration" in query:
            return [
                {
                    "title": "Spring Boot Docs",
                    "url": "https://docs.spring.io/spring-boot/reference/",
                    "snippet": "Spring Boot auto-configuration loads application beans dynamically based on active classpath jars.",
                },
                {
                    "title": "Bad JS Link",
                    "url": "javascript:alert(1)",
                    "snippet": "Spring Boot auto-configuration loads application beans dynamically based on active classpath jars.",
                },
            ]
        if "two-phase commit" in query:
            return [
                {
                    "title": "Distributed Systems Guide",
                    "url": "https://example.org/tx-guide",
                    "snippet": "Distributed coordinators weigh two-phase commit overhead against eventual consistency guarantees.",
                }
            ]
        return []

    with patch.object(AnswerAnalysisService, "_query_external_provider", side_effect=fake_query):
        res = client.post("/api/v1/analysis/full", json={"text": long_text, "includeQuality": False})

    assert res.status_code == 200
    plag = res.json()["plagiarism"]
    assert len(queried) == 6  # distributed sampling across 12 sentences
    assert plag["checkedPassageCount"] == 6
    assert plag["totalCandidatePassages"] == 12
    assert plag["exactMatchCount"] == 1
    assert plag["approximateMatchCount"] == 1
    assert all(s["url"].startswith("https://") for s in plag["sources"])
    assert "Word-weighted" in plag["similarityCalculationExplanation"]
    assert "snippets" in plag["snippetVerificationNote"].lower()


def test_short_phrase_overlap_is_not_labeled_full_exact_match():
    score, match_type = AnswerAnalysisService._compute_text_overlap(
        "My payment microservice processes Stripe webhooks asynchronously using Kafka dead letter queues when downstream bank gateways time out repeatedly.",
        "Bank gateways time out during peak holiday settlement cycles on legacy mainframe endpoints.",
    )
    assert match_type != "EXACT"


def test_external_providers_serper_tavily_google_cse_parse_and_validate_urls(monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        if "serper.dev" in str(request.url):
            return httpx.Response(200, json={"organic": [
                {"title": "Valid Serper", "link": "https://docs.python.org/3/", "snippet": "Python docs"},
                {"title": "Unsafe URL", "link": "ftp://bad.local/x", "snippet": "Ignore"},
            ]})
        if "tavily.com" in str(request.url):
            return httpx.Response(200, json={"results": [
                {"title": "Valid Tavily", "url": "https://react.dev/learn", "content": "React tutorial"},
            ]})
        if "googleapis.com" in str(request.url):
            return httpx.Response(200, json={"items": [
                {"title": "Valid GCSE", "link": "https://spring.io/guides", "snippet": "Spring guide"},
            ]})
        return httpx.Response(404)

    transport = httpx.MockTransport(handler)
    import anyio

    async def run_checks():
        async with httpx.AsyncClient(transport=transport) as mock_client:
            monkeypatch.setattr(settings, "SERPER_API_KEY", "k1")
            s_hits = await AnswerAnalysisService._query_external_provider(mock_client, "serper", "python")
            assert len(s_hits) == 1 and s_hits[0]["url"] == "https://docs.python.org/3/"

            monkeypatch.setattr(settings, "TAVILY_API_KEY", "k2")
            t_hits = await AnswerAnalysisService._query_external_provider(mock_client, "tavily", "react")
            assert len(t_hits) == 1 and t_hits[0]["url"] == "https://react.dev/learn"

            monkeypatch.setattr(settings, "GOOGLE_CSE_API_KEY", "k3")
            monkeypatch.setattr(settings, "GOOGLE_CSE_CX", "cx3")
            g_hits = await AnswerAnalysisService._query_external_provider(mock_client, "google_cse", "spring")
            assert len(g_hits) == 1 and g_hits[0]["url"] == "https://spring.io/guides"

    anyio.run(run_checks)


def test_plagiarism_unavailable_when_no_provider_or_provider_fails(monkeypatch):
    monkeypatch.setattr(settings, "PLAGIARISM_PROVIDER", "none")
    res1 = client.post(
        "/api/v1/analysis/plagiarism",
        json={"text": "Spring Boot auto-configuration loads beans conditionally based on classpath dependencies."},
    )
    assert res1.status_code == 200
    assert res1.json()["available"] is False
    assert res1.json()["statusMessage"] == "Online plagiarism verification unavailable."
    assert res1.json()["similarityPercentage"] is None

    monkeypatch.setattr(settings, "PLAGIARISM_PROVIDER", "tavily")
    monkeypatch.setattr(settings, "TAVILY_API_KEY", "test-key")
    with patch.object(AnswerAnalysisService, "_query_external_provider", side_effect=RuntimeError("429 Rate Limit")):
        res2 = client.post(
            "/api/v1/analysis/plagiarism",
            json={"text": "Spring Boot auto-configuration loads beans conditionally based on classpath dependencies."},
        )
    assert res2.status_code == 200
    assert res2.json()["available"] is False
    assert res2.json()["similarityPercentage"] is None
    assert "unavailable" in res2.json()["statusMessage"].lower()
