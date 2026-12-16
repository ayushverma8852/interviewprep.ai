import asyncio
from datetime import datetime, timezone
import logging
import math
import re
from collections import Counter
from typing import Dict, List, Optional, Tuple
from urllib.parse import urlparse
import httpx

from app.config.settings import is_valid_api_key, settings
from app.models.analysis import (
    AiContentAnalysisResult,
    AiContentPatternItem,
    AnswerAnalysisRequest,
    AnswerQualityResult,
    FullAnswerAnalysisResponse,
    MatchedPassageItem,
    OriginalityAnalysisResult,
    PlagiarismAnalysisResult,
    PlagiarismSourceItem,
    StylometricMetrics,
    WritingPatternAnalysisResult,
)
from app.services.ai_provider import get_ai_provider

logger = logging.getLogger("ai_service.analysis")

AI_DETECTION_DISCLAIMER = (
    "This AI-writing pattern score is a heuristic style estimate—not a scientifically validated probability "
    "or proof of AI authorship. It never claims 100% accuracy: structured human technical answers can be "
    "falsely flagged, and AI-written text can go undetected. Interview scores are never penalized by this metric."
)

AI_METHODOLOGY_NOTE = (
    "Computed strictly from exact submitted text using deterministic stylometric heuristics "
    "(sentence-length variance, repeated n-gram phrases, starter symmetry, formal boilerplate transitions, "
    "lexical diversity, and half-to-half cadence consistency). No neural AI detector is executed."
)

PLAGIARISM_DISCLAIMER = (
    "Online plagiarism checking and AI-writing pattern analysis measure different signals. "
    "Search matches inspect short public search snippets only (not full webpage text or private repositories) "
    "and do not constitute definitive proof of plagiarism."
)

SNIPPET_VERIFICATION_NOTE = (
    "Matches compare complete candidate sentences against public search engine result snippets only, "
    "rather than full fetched web page bodies."
)

ORIGINALITY_LIMITATIONS = (
    "Originality percentage is derived exclusively from verified online similarity checks (never as 100 minus AI pattern score, "
    "since AI-assisted writing can be original and human writing can still be copied). Unchecked passages, private repos, "
    "and paywalled articles are outside verification scope."
)

FORMAL_EXPRESSION_PHRASES = [
    "in conclusion",
    "furthermore",
    "moreover",
    "additionally",
    "it is important to note",
    "it is worth noting",
    "in today's",
    "in modern software",
    "plays a crucial role",
    "comprehensive overview",
    "key considerations",
    "seamlessly",
    "robust and scalable",
    "leverage",
    "facilitate",
    "utilize",
    "delve into",
    "overall, ",
    "in summary",
    "as a result",
    "on the other hand",
]

GENERIC_OPENING_PREFIXES = (
    "in conclusion",
    "in summary",
    "to summarize",
    "overall",
    "furthermore",
    "moreover",
    "additionally",
    "for example",
    "on the other hand",
    "it is important to note",
)

STOP_WORDS = {
    "the", "and", "that", "this", "with", "from", "for", "are", "was", "were",
    "have", "has", "had", "into", "when", "where", "which", "while", "will",
    "can", "could", "should", "would", "also", "such", "than", "then", "they",
    "them", "their", "there", "these", "those", "about", "because", "using",
    "used", "use", "make", "makes", "very", "more", "most", "some", "each",
}


def _split_sentences(text: str) -> List[str]:
    cleaned = re.sub(r"\s+", " ", (text or "").strip())
    if not cleaned:
        return []
    parts = re.split(r"(?<=[.!?])\s+|\n+", cleaned)
    return [p.strip() for p in parts if p.strip() and len(re.findall(r"[A-Za-z0-9']+", p)) >= 2]


def _tokenize(text: str) -> List[str]:
    return re.findall(r"[a-z0-9']+", (text or "").lower())


def _normalize_for_match(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", (text or "").lower())).strip()


def _is_valid_http_url(url: Optional[str]) -> bool:
    if not url or not isinstance(url, str):
        return False
    try:
        parsed = urlparse(url.strip())
        return parsed.scheme in {"http", "https"} and bool(parsed.netloc)
    except Exception:
        return False


def _normalize_url_key(url: str) -> str:
    parsed = urlparse(url.strip())
    netloc = parsed.netloc.lower()
    path = parsed.path.rstrip("/")
    query = f"?{parsed.query}" if parsed.query else ""
    return f"{parsed.scheme.lower()}://{netloc}{path}{query}"


class AnswerAnalysisService:
    @staticmethod
    def _inspect_style(text: str):
        words = _tokenize(text)
        word_count = len(words)
        sentences = _split_sentences(text)
        if not sentences:
            sentences = [text]

        sentence_lengths = [max(1, len(_tokenize(s))) for s in sentences]
        avg_len = sum(sentence_lengths) / len(sentence_lengths)
        variance = (
            sum((x - avg_len) ** 2 for x in sentence_lengths) / len(sentence_lengths)
            if len(sentence_lengths) > 1
            else 0.0
        )
        std_dev = math.sqrt(variance)
        cv = (std_dev / avg_len) if avg_len > 0 else 0.0

        unique_words = len(set(words))
        lexical_diversity = (unique_words / word_count) if word_count > 0 else 0.0

        starters = []
        for s in sentences:
            toks = _tokenize(s)
            if len(toks) >= 2:
                starters.append(f"{toks[0]} {toks[1]}")
            elif toks:
                starters.append(toks[0])

        starter_counts = Counter(starters)
        repeated_starter_instances = sum(cnt - 1 for cnt in starter_counts.values() if cnt > 1)
        repeated_starter_ratio = (
            repeated_starter_instances / len(sentences) if len(sentences) > 0 else 0.0
        )

        # Repeated 3-word and meaningful 2-word phrases across the submitted answer
        repeated_phrases: List[str] = []
        if word_count >= 12:
            trigrams = [" ".join(words[i : i + 3]) for i in range(len(words) - 2)]
            for phrase, cnt in Counter(trigrams).most_common(12):
                if cnt >= 2:
                    content_tokens = [w for w in phrase.split() if w not in STOP_WORDS]
                    if len(content_tokens) >= 2 and phrase not in repeated_phrases:
                        repeated_phrases.append(phrase)
                if len(repeated_phrases) >= 5:
                    break

            if len(repeated_phrases) < 5:
                bigrams = [" ".join(words[i : i + 2]) for i in range(len(words) - 1)]
                for phrase, cnt in Counter(bigrams).most_common(12):
                    if cnt >= 2:
                        toks = phrase.split()
                        if all(t not in STOP_WORDS and len(t) > 2 for t in toks) and not any(
                            phrase in existing for existing in repeated_phrases
                        ):
                            repeated_phrases.append(phrase)
                    if len(repeated_phrases) >= 5:
                        break

        # Half-to-half writing consistency (cadence & lexical variation drift)
        consistency_drift = 0.0
        if len(sentence_lengths) >= 4:
            mid = len(sentence_lengths) // 2
            first_avg = sum(sentence_lengths[:mid]) / max(1, mid)
            second_avg = sum(sentence_lengths[mid:]) / max(1, len(sentence_lengths) - mid)
            consistency_drift = abs(first_avg - second_avg) / max(1.0, avg_len)

        lowered = f" {text.lower()} "
        matched_phrases: List[str] = []
        for phrase in FORMAL_EXPRESSION_PHRASES:
            if phrase in lowered:
                matched_phrases.append(phrase.strip(" ,"))
        formal_phrase_count = len(matched_phrases)

        lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
        colon_lines = [ln for ln in lines if re.match(r"^(?:[-*\d.)]+\s*)?[A-Za-z0-9 /_-]{2,40}:", ln)]
        structural_symmetry = (len(colon_lines) >= 3) or (len(sentences) >= 4 and cv < 0.24)

        contractions = len(re.findall(r"\b(?:i'm|i've|we're|it's|don't|didn't|can't|won't|that's|we've)\b", text.lower()))
        first_person = len(re.findall(r"\b(?:i|my|we|our)\b", text.lower()))
        reasoning_markers = len(
            re.findall(
                r"\b(?:because|therefore|since|trade-off|tradeoff|however|whereas|for example|in practice|latency|memory|throughput)\b",
                text.lower(),
            )
        )

        return {
            "word_count": word_count,
            "sentences": sentences,
            "avg_len": avg_len,
            "std_dev": std_dev,
            "cv": cv,
            "lexical_diversity": lexical_diversity,
            "starters": starters,
            "starter_counts": starter_counts,
            "repeated_starter_ratio": repeated_starter_ratio,
            "repeated_phrases": repeated_phrases,
            "matched_phrases": matched_phrases,
            "formal_phrase_count": formal_phrase_count,
            "colon_lines": colon_lines,
            "structural_symmetry": structural_symmetry,
            "consistency_drift": consistency_drift,
            "contractions": contractions,
            "first_person": first_person,
            "reasoning_markers": reasoning_markers,
        }

    @classmethod
    def analyze_ai_content(cls, request: AnswerAnalysisRequest) -> AiContentAnalysisResult:
        text = request.text.strip()
        info = cls._inspect_style(text)
        word_count = info["word_count"]
        sentences = info["sentences"]
        avg_len = info["avg_len"]
        std_dev = info["std_dev"]
        cv = info["cv"]
        starter_counts = info["starter_counts"]
        starters = info["starters"]
        repeated_starter_ratio = info["repeated_starter_ratio"]
        repeated_phrases = info["repeated_phrases"]
        matched_phrases = info["matched_phrases"]
        formal_phrase_count = info["formal_phrase_count"]
        colon_lines = info["colon_lines"]
        structural_symmetry = info["structural_symmetry"]
        consistency_drift = info["consistency_drift"]
        contractions = info["contractions"]
        first_person = info["first_person"]

        metrics = StylometricMetrics(
            wordCount=word_count,
            sentenceCount=len(sentences),
            averageSentenceLength=round(avg_len, 2),
            sentenceLengthStdDev=round(std_dev, 2),
            lexicalDiversity=round(info["lexical_diversity"], 3),
            repeatedStarterRatio=round(repeated_starter_ratio, 3),
            repeatedPhraseCount=len(repeated_phrases),
            formalPhraseCount=formal_phrase_count,
            consistencyDrift=round(consistency_drift, 3),
        )

        # Very short answer guard: return Insufficient Evidence instead of misleading numbers
        if word_count < 25:
            unit = "word" if word_count == 1 else "words"
            return AiContentAnalysisResult(
                available=True,
                insufficientEvidence=True,
                estimatedAiPatternScore=None,
                estimatedAiLikelihood=None,
                estimatedHumanWriting=None,
                confidenceLevel="Insufficient Evidence",
                detectedPatterns=[],
                repeatedPhrases=repeated_phrases,
                repetitiveStructuresDetected=False,
                genericFormalExpressionsDetected=formal_phrase_count > 0,
                uniformSentenceStructureDetected=False,
                interpretation=(
                    f"Submitted answer is too short ({word_count} {unit}) for reliable AI-writing pattern analysis. "
                    "At least 25 words across multiple sentences are needed before computing stylometric scores."
                ),
                methodologyNote=AI_METHODOLOGY_NOTE,
                disclaimer=AI_DETECTION_DISCLAIMER,
                metrics=metrics,
            )

        detected_patterns: List[AiContentPatternItem] = []
        signal_points = 12.0

        repetitive_detected = False
        if repeated_starter_ratio >= 0.2 or len(repeated_phrases) >= 2 or (
            len(sentences) >= 4 and len(set(starters)) <= max(2, len(sentences) // 2)
        ):
            repetitive_detected = True
            signal_points += 18.0 + min(8.0, len(repeated_phrases) * 2.5)
            top_starters = [k for k, v in starter_counts.items() if v > 1][:3]
            examples = [f'"{st}..."' for st in top_starters] + [f'"{p}"' for p in repeated_phrases[:2]]
            detected_patterns.append(
                AiContentPatternItem(
                    category="repetitive_structure",
                    title="Repetitive Sentence Structures or Repeated Phrases",
                    severity="moderate" if (repeated_starter_ratio < 0.35 and len(repeated_phrases) < 3) else "high",
                    description="Repeated sentence openings or recurring multi-word phrases reduce natural syntactic variety.",
                    explanation="Observed recurring sentence starters or 3-word phrases across consecutive statements.",
                    examples=examples[:4],
                )
            )

        formal_detected = False
        if formal_phrase_count >= 2 or (word_count < 90 and formal_phrase_count >= 1):
            formal_detected = True
            signal_points += min(28.0, formal_phrase_count * 9.0)
            detected_patterns.append(
                AiContentPatternItem(
                    category="formal_expressions",
                    title="Generic or Overly Formal Transitional Expressions",
                    severity="high" if formal_phrase_count >= 3 else "moderate",
                    description="Contains formal transitions or summary markers frequently observed in template or LLM outputs.",
                    explanation="Detected textbook connectors and high-level boilerplate phrasing rather than conversational or concrete implementation prose.",
                    examples=matched_phrases[:4],
                )
            )

        uniform_detected = False
        if len(sentences) >= 3 and cv < 0.28:
            uniform_detected = True
            signal_points += 20.0
            detected_patterns.append(
                AiContentPatternItem(
                    category="sentence_uniformity",
                    title="Unusually Uniform Sentence Length Patterns",
                    severity="high" if cv < 0.16 else "moderate",
                    description=(
                        f"Sentences cluster closely around ~{round(avg_len, 1)} words "
                        f"(std dev {round(std_dev, 1)}), showing low length variation."
                    ),
                    explanation="Unusually uniform sentence lengths suggest even, templated cadence rather than spontaneous natural variation.",
                    examples=[],
                )
            )

        if len(colon_lines) >= 3:
            signal_points += 14.0
            detected_patterns.append(
                AiContentPatternItem(
                    category="scaffolded_formatting",
                    title="Symmetric Label-Colon Formatting",
                    severity="moderate",
                    description="Repeated labeled bullet points or numbered takeaways follow an even template layout.",
                    explanation="Structured label-colon scaffolding often mirrors generated outline responses.",
                    examples=[ln[:60] for ln in colon_lines[:3]],
                )
            )

        if contractions >= 1 or first_person >= 2:
            signal_points -= min(18.0, contractions * 5.0 + first_person * 3.0)
        if len(sentences) >= 4 and cv >= 0.45:
            signal_points -= 12.0

        if word_count < 55:
            signal_points = min(signal_points, 65.0)

        pattern_score = int(max(5, min(92, round(signal_points))))
        human_estimate = 100 - pattern_score

        strong_signals = sum([repetitive_detected, formal_detected, uniform_detected, len(colon_lines) >= 3])
        if word_count < 60 or len(sentences) < 3 or (strong_signals < 2 and pattern_score < 70):
            confidence = "Low"
        else:
            confidence = "Moderate"

        if pattern_score >= 65:
            interpretation = (
                "The answer exhibits several writing patterns commonly seen in structured or AI-assisted text. "
                "This heuristic AI-writing pattern score does not prove that AI was used."
            )
        elif pattern_score >= 40:
            interpretation = (
                "The answer blends formal structure with natural variation. "
                "This heuristic pattern estimate cannot establish authorship."
            )
        else:
            interpretation = (
                "The answer primarily shows varied sentence cadence and direct personal phrasing. "
                "This remains a heuristic estimate rather than authorship proof."
            )

        return AiContentAnalysisResult(
            available=True,
            insufficientEvidence=False,
            estimatedAiPatternScore=pattern_score,
            estimatedAiLikelihood=pattern_score,
            estimatedHumanWriting=human_estimate,
            confidenceLevel=confidence,
            detectedPatterns=detected_patterns,
            repeatedPhrases=repeated_phrases,
            repetitiveStructuresDetected=repetitive_detected,
            genericFormalExpressionsDetected=formal_detected,
            uniformSentenceStructureDetected=uniform_detected or structural_symmetry,
            interpretation=interpretation,
            methodologyNote=AI_METHODOLOGY_NOTE,
            disclaimer=AI_DETECTION_DISCLAIMER,
            metrics=metrics,
        )

    @classmethod
    def analyze_writing_patterns(
        cls,
        request: AnswerAnalysisRequest,
        ai_content: AiContentAnalysisResult,
    ) -> WritingPatternAnalysisResult:
        info = cls._inspect_style(request.text.strip())
        sentences = info["sentences"]
        avg_len = info["avg_len"]
        std_dev = info["std_dev"]
        cv = info["cv"]
        lex = info["lexical_diversity"]
        drift = info["consistency_drift"]

        sentence_structure = (
            f"{len(sentences)} sentence(s), averaging {round(avg_len, 1)} words "
            f"(std dev {round(std_dev, 1)}). "
            + (
                "Sentence lengths are closely clustered (low burstiness)."
                if len(sentences) >= 3 and cv < 0.28
                else "Shows natural variation in sentence length."
            )
        )

        vocabulary_patterns = (
            f"Lexical diversity ratio is {round(lex, 2)} across {info['word_count']} words. "
            + (
                "Vocabulary is varied relative to length."
                if lex >= 0.55
                else "Reuses recurring domain or structural terms across statements."
            )
        )

        if info["repeated_phrases"]:
            repetition = (
                f"Detected {len(info['repeated_phrases'])} recurring phrase(s) "
                f"({', '.join(info['repeated_phrases'][:3])})."
            )
        elif ai_content.repetitiveStructuresDetected:
            repetition = "Detected repeated sentence openings across statements."
        else:
            repetition = "Minimal phrase or opener repetition across sentences."

        generic_explanations = (
            f"Found {info['formal_phrase_count']} formal/template connector phrase(s) ({', '.join(info['matched_phrases'][:3])})."
            if info["formal_phrase_count"] > 0
            else "Direct technical phrasing without generic template transitions."
        )

        natural_variation = (
            f"Observed natural language cues ({info['contractions']} contraction(s), std dev {round(std_dev, 1)})."
            if info["contractions"] > 0 or (len(sentences) >= 3 and cv >= 0.35)
            else "Consistent formal register with limited colloquial variation."
        )

        if len(sentences) < 4:
            writing_consistency = "Too few sentences to measure long-range tone or cadence consistency drift."
        elif drift < 0.18:
            writing_consistency = f"High half-to-half cadence consistency (drift {round(drift, 2)}), maintaining nearly identical pacing throughout."
        else:
            writing_consistency = f"Natural cadence shift between earlier and later sentences (drift {round(drift, 2)})."

        personal_examples = (
            f"Includes personal context or applied reasoning signals ({info['first_person']} first-person cue(s), "
            f"{info['reasoning_markers']} causal/trade-off indicator(s))."
            if (info["first_person"] > 0 or info["reasoning_markers"] >= 2)
            else "Limited personal experience or concrete production trade-off cues detected."
        )

        return WritingPatternAnalysisResult(
            sentenceStructure=sentence_structure,
            vocabularyPatterns=vocabulary_patterns,
            repetition=repetition,
            repeatedPhrases=info["repeated_phrases"],
            genericExplanations=generic_explanations,
            naturalLanguageVariation=natural_variation,
            writingConsistency=writing_consistency,
            personalExamplesAndReasoning=personal_examples,
            patterns=ai_content.detectedPatterns,
        )

    @staticmethod
    def _plagiarism_provider_status() -> Tuple[str, bool]:
        provider = (settings.PLAGIARISM_PROVIDER or "none").strip().lower()
        if provider == "serper" and is_valid_api_key(settings.SERPER_API_KEY):
            return "serper", True
        if provider == "tavily" and is_valid_api_key(settings.TAVILY_API_KEY):
            return "tavily", True
        if (
            provider == "google_cse"
            and is_valid_api_key(settings.GOOGLE_CSE_API_KEY)
            and is_valid_api_key(settings.GOOGLE_CSE_CX)
        ):
            return "google_cse", True
        return provider, False

    @staticmethod
    def _select_representative_passages(sentences: List[str], max_passages: int = 6) -> List[str]:
        candidates: List[str] = []
        for s in sentences:
            norm = _normalize_for_match(s)
            toks = [t for t in norm.split() if len(t) > 1]
            non_stop = [t for t in toks if t not in STOP_WORDS]
            if len(toks) < 7 or len(non_stop) < 4:
                continue
            if any(norm.startswith(prefix) and len(toks) < 10 for prefix in GENERIC_OPENING_PREFIXES):
                continue
            candidates.append(s)

        if len(candidates) <= max_passages:
            return candidates

        # Evenly distribute selection across beginning, middle, and end of long answers
        indices = []
        step = (len(candidates) - 1) / (max_passages - 1)
        for i in range(max_passages):
            idx = round(i * step)
            if idx not in indices:
                indices.append(idx)
        return [candidates[i] for i in indices]

    @staticmethod
    async def _query_external_provider(
        client: httpx.AsyncClient, provider: str, query: str
    ) -> List[Dict[str, str]]:
        if provider == "serper":
            resp = await client.post(
                "https://google.serper.dev/search",
                headers={"X-API-KEY": settings.SERPER_API_KEY or "", "Content-Type": "application/json"},
                json={"q": query, "num": 4},
            )
            resp.raise_for_status()
            data = resp.json()
            return [
                {
                    "title": str(item.get("title") or "Web Result"),
                    "url": str(item.get("link", "")).strip(),
                    "snippet": str(item.get("snippet") or ""),
                }
                for item in (data.get("organic") or [])
                if _is_valid_http_url(item.get("link"))
            ]

        if provider == "tavily":
            resp = await client.post(
                "https://api.tavily.com/search",
                json={
                    "api_key": settings.TAVILY_API_KEY or "",
                    "query": query,
                    "max_results": 4,
                    "search_depth": "basic",
                },
            )
            resp.raise_for_status()
            data = resp.json()
            return [
                {
                    "title": str(item.get("title") or "Web Result"),
                    "url": str(item.get("url", "")).strip(),
                    "snippet": str(item.get("content") or ""),
                }
                for item in (data.get("results") or [])
                if _is_valid_http_url(item.get("url"))
            ]

        if provider == "google_cse":
            resp = await client.get(
                "https://www.googleapis.com/customsearch/v1",
                params={
                    "key": settings.GOOGLE_CSE_API_KEY or "",
                    "cx": settings.GOOGLE_CSE_CX or "",
                    "q": query,
                    "num": 4,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            return [
                {
                    "title": str(item.get("title") or "Web Result"),
                    "url": str(item.get("link", "")).strip(),
                    "snippet": str(item.get("snippet") or ""),
                }
                for item in (data.get("items") or [])
                if _is_valid_http_url(item.get("link"))
            ]

        return []

    @staticmethod
    def _compute_text_overlap(passage: str, candidate_snippet: str) -> Tuple[float, Optional[str]]:
        norm_p = _normalize_for_match(passage)
        norm_s = _normalize_for_match(candidate_snippet)
        if not norm_p or not norm_s:
            return 0.0, None

        p_tokens = [t for t in norm_p.split() if len(t) > 1]
        s_tokens = [t for t in norm_s.split() if len(t) > 1]
        if len(p_tokens) < 6 or len(s_tokens) < 6:
            return 0.0, None

        p_joined = " ".join(p_tokens)
        s_joined = " ".join(s_tokens)
        # Complete-sentence exact match: requires >= 8 tokens and complete passage containment + high coverage
        if len(p_tokens) >= 8 and (p_joined in s_joined or s_joined in p_joined):
            coverage = len(set(p_tokens) & set(s_tokens)) / max(1, len(set(p_tokens)))
            if coverage >= 0.85:
                return round(min(98.0, max(88.0, coverage * 100.0)), 1), "EXACT"

        # Near-complete exact sentence overlap: require multiple matching 5-grams AND >= 80% token match
        p_grams = {" ".join(p_tokens[i : i + 5]) for i in range(max(0, len(p_tokens) - 4))}
        s_grams = {" ".join(s_tokens[i : i + 5]) for i in range(max(0, len(s_tokens) - 4))}
        shared_grams = len(p_grams & s_grams) if (p_grams and s_grams) else 0
        token_coverage = len(set(p_tokens) & set(s_tokens)) / max(1, len(set(p_tokens)))
        if len(p_tokens) >= 8 and shared_grams >= 2 and token_coverage >= 0.80:
            return round(min(96.0, token_coverage * 100.0), 1), "EXACT"

        # Approximate lexical/phrase similarity (kept strictly separate from EXACT matches)
        shared = set(p_tokens) & set(s_tokens)
        jaccard = len(shared) / max(1, len(set(p_tokens) | set(s_tokens)))
        containment = len(shared) / max(1, min(len(set(p_tokens)), len(set(s_tokens))))
        blended = round(max(jaccard * 100.0, containment * 72.0), 1)
        if shared_grams >= 1 or blended >= 38.0:
            return min(84.0, max(38.0, blended)), "APPROXIMATE"
        return 0.0, None

    @classmethod
    async def analyze_plagiarism(cls, request: AnswerAnalysisRequest) -> PlagiarismAnalysisResult:
        all_sentences = _split_sentences(request.text)
        provider, configured = cls._plagiarism_provider_status()
        if not configured:
            return PlagiarismAnalysisResult(
                available=False,
                provider=provider or "none",
                statusMessage="Online plagiarism verification unavailable.",
                similarityPercentage=None,
                similarityCalculationExplanation="Not calculated because no external search provider is configured.",
                snippetVerificationNote=SNIPPET_VERIFICATION_NOTE,
                checkedPassageCount=0,
                totalCandidatePassages=0,
                exactMatchCount=0,
                approximateMatchCount=0,
                matchedPassages=[],
                unmatchedPassages=[],
                sources=[],
                unverifiedSources=[],
                disclaimer=PLAGIARISM_DISCLAIMER,
            )

        all_candidates = [s for s in all_sentences if len(_tokenize(s)) >= 7]
        sampled = cls._select_representative_passages(all_sentences, max_passages=6)
        if not sampled:
            return PlagiarismAnalysisResult(
                available=True,
                provider=provider,
                statusMessage="Answer contains insufficient non-generic sentence length for online passage comparison.",
                similarityPercentage=0.0,
                similarityCalculationExplanation="0% because no substantial non-generic sentences (>= 7 words) were present to search.",
                snippetVerificationNote=SNIPPET_VERIFICATION_NOTE,
                checkedPassageCount=0,
                totalCandidatePassages=len(all_candidates),
                exactMatchCount=0,
                approximateMatchCount=0,
                matchedPassages=[],
                unmatchedPassages=all_sentences,
                sources=[],
                unverifiedSources=[],
                disclaimer=PLAGIARISM_DISCLAIMER,
            )

        semaphore = asyncio.Semaphore(3)
        matched_passages: List[MatchedPassageItem] = []
        matched_set = set()
        sources_map: Dict[str, PlagiarismSourceItem] = {}
        unverified_sources: List[str] = []

        async def _check_one(client: httpx.AsyncClient, sentence: str):
            query = " ".join(sentence.split()[:22])
            async with semaphore:
                hits = await cls._query_external_provider(client, provider, query)
                return sentence, hits

        async with httpx.AsyncClient(timeout=settings.PLAGIARISM_TIMEOUT_SECONDS) as client:
            tasks = [_check_one(client, sentence) for sentence in sampled]
            results = await asyncio.gather(*tasks, return_exceptions=True)

        for idx, res in enumerate(results):
            sentence = sampled[idx]
            if isinstance(res, Exception):
                logger.warning("External similarity query failed (%s): %s", provider, res)
                unverified_sources.append(f"Passage {idx + 1} query could not be verified via {provider}.")
                continue

            _, hits = res
            if not hits:
                continue

            best_score = 0.0
            best_type: Optional[str] = None
            best_hit: Optional[Dict[str, str]] = None

            for hit in hits:
                score, match_type = cls._compute_text_overlap(sentence, hit.get("snippet", ""))
                if match_type and score > best_score:
                    best_score = score
                    best_type = match_type
                    best_hit = hit

            if best_hit and best_type:
                url = best_hit.get("url", "")
                if not _is_valid_http_url(url):
                    continue
                url_key = _normalize_url_key(url)
                title = best_hit.get("title", "External Source")
                matched_set.add(sentence)
                matched_passages.append(
                    MatchedPassageItem(
                        passage=sentence,
                        matchType=best_type,  # type: ignore[arg-type]
                        similarityScore=best_score,
                        sourceUrl=url,
                        sourceTitle=title,
                        contentType="SEARCH_SNIPPET",
                    )
                )
                existing = sources_map.get(url_key)
                if not existing or best_score > existing.similarityScore:
                    sources_map[url_key] = PlagiarismSourceItem(
                        title=title,
                        url=url,
                        snippet=best_hit.get("snippet", ""),
                        similarityScore=best_score,
                        matchType=best_type,  # type: ignore[arg-type]
                        contentType="SEARCH_SNIPPET",
                        verified=True,
                    )

        if len(unverified_sources) == len(sampled) and not matched_passages:
            return PlagiarismAnalysisResult(
                available=False,
                provider=provider,
                statusMessage="Online plagiarism verification unavailable: external search provider failed to respond.",
                similarityPercentage=None,
                similarityCalculationExplanation="Similarity could not be computed because all external verification queries failed.",
                snippetVerificationNote=SNIPPET_VERIFICATION_NOTE,
                checkedPassageCount=0,
                totalCandidatePassages=len(all_candidates),
                exactMatchCount=0,
                approximateMatchCount=0,
                matchedPassages=[],
                unmatchedPassages=[],
                sources=[],
                unverifiedSources=unverified_sources,
                disclaimer=PLAGIARISM_DISCLAIMER,
            )

        exact_cnt = sum(1 for m in matched_passages if m.matchType == "EXACT")
        approx_cnt = sum(1 for m in matched_passages if m.matchType == "APPROXIMATE")

        verified_passages = [sampled[i] for i, r in enumerate(results) if not isinstance(r, Exception)]
        verified_word_total = sum(max(1, len(_tokenize(p))) for p in verified_passages)
        weighted_overlap_sum = sum(
            max(1, len(_tokenize(m.passage))) * m.similarityScore for m in matched_passages
        )
        overall_similarity = (
            round(weighted_overlap_sum / max(1, verified_word_total), 1)
            if verified_passages
            else 0.0
        )

        unmatched_passages = [s for s in verified_passages if s not in matched_set]
        calc_explanation = (
            f"Word-weighted average overlap across {len(verified_passages)} verified representative passage(s) "
            f"(out of {len(all_candidates)} substantial candidate sentences)."
        )
        status_msg = (
            f"Verified {len(verified_passages)} representative passage(s) via {provider} search snippets. "
            f"Found {exact_cnt} exact and {approx_cnt} approximate match(es)."
            if matched_passages
            else f"Verified {len(verified_passages)} representative passage(s) via {provider} search snippets; no close online matches detected."
        )

        return PlagiarismAnalysisResult(
            available=True,
            provider=provider,
            statusMessage=status_msg,
            similarityPercentage=overall_similarity,
            similarityCalculationExplanation=calc_explanation,
            snippetVerificationNote=SNIPPET_VERIFICATION_NOTE,
            checkedPassageCount=len(verified_passages),
            totalCandidatePassages=len(all_candidates),
            exactMatchCount=exact_cnt,
            approximateMatchCount=approx_cnt,
            matchedPassages=matched_passages,
            unmatchedPassages=unmatched_passages,
            sources=list(sources_map.values()),
            unverifiedSources=unverified_sources,
            disclaimer=PLAGIARISM_DISCLAIMER,
        )

    @classmethod
    def build_originality_assessment(
        cls,
        request: AnswerAnalysisRequest,
        plagiarism: PlagiarismAnalysisResult,
        writing_patterns: WritingPatternAnalysisResult,
    ) -> OriginalityAnalysisResult:
        all_sentences = _split_sentences(request.text.strip())
        if not plagiarism.available:
            return OriginalityAnalysisResult(
                verifiedOnlineCheck=False,
                estimatedOriginalityPercentage=None,
                similarityPercentage=None,
                potentiallyOriginalPassages=all_sentences[:4],
                potentiallyCopiedPassages=[],
                sourceReferences=[],
                assessmentSummary=(
                    "Online plagiarism verification unavailable, so source-overlap originality percentage cannot be verified. "
                    + writing_patterns.personalExamplesAndReasoning
                ),
                limitations=ORIGINALITY_LIMITATIONS,
            )

        sim = plagiarism.similarityPercentage if plagiarism.similarityPercentage is not None else 0.0
        est_originality = round(max(0.0, min(100.0, 100.0 - sim)), 1)
        source_refs = [s.url for s in plagiarism.sources if _is_valid_http_url(s.url)]

        if plagiarism.matchedPassages:
            summary = (
                f"Based on verified search-snippet comparisons ({sim}% word-weighted similarity), "
                f"{len(plagiarism.unmatchedPassages)} checked passage(s) had no close web match while "
                f"{len(plagiarism.matchedPassages)} passage(s) overlapped with accessible web snippets."
            )
        else:
            summary = (
                f"Verified search-snippet checks found 0 matching passages across {plagiarism.checkedPassageCount} checked segment(s). "
                + writing_patterns.personalExamplesAndReasoning
            )

        return OriginalityAnalysisResult(
            verifiedOnlineCheck=True,
            estimatedOriginalityPercentage=est_originality,
            similarityPercentage=sim,
            potentiallyOriginalPassages=plagiarism.unmatchedPassages,
            potentiallyCopiedPassages=plagiarism.matchedPassages,
            sourceReferences=source_refs,
            assessmentSummary=summary,
            limitations=ORIGINALITY_LIMITATIONS,
        )

    @classmethod
    async def analyze_quality(cls, request: AnswerAnalysisRequest) -> AnswerQualityResult:
        try:
            provider = get_ai_provider()
        except Exception as exc:
            return AnswerQualityResult(
                available=False,
                overallQualitySummary="AI quality scoring is unavailable because the AI provider is not configured.",
                improvementSuggestions=[
                    "Include concrete system trade-offs or a brief production example in your own words.",
                ],
                providerError=str(exc),
            )

        try:
            res = await provider.evaluate_answer(
                question=(
                    request.questionText.strip()
                    if request.questionText and request.questionText.strip()
                    else "Explain this technical concept clearly with practical examples."
                ),
                expected_concepts=[],
                student_answer=request.text.strip(),
                technology=(request.technology.strip() if request.technology else "Software Engineering"),
                difficulty="Intermediate",
            )
            suggestions = list(res.improvementSuggestions or res.improvements or [])
            if not suggestions:
                suggestions = [
                    "Add specific implementation details, complexity trade-offs, or real debugging experience."
                ]
            return AnswerQualityResult(
                available=True,
                grammarAndClarityScore=res.clarity if res.clarity > 0 else res.score,
                technicalCorrectnessScore=res.correctness,
                relevanceScore=res.relevance,
                completenessScore=res.completeness,
                overallQualitySummary=res.explanation or "Evaluated across correctness, relevance, clarity, and completeness.",
                improvementSuggestions=suggestions,
            )
        except Exception as exc:
            logger.warning("Answer quality evaluation failed cleanly: %s", exc)
            return AnswerQualityResult(
                available=False,
                overallQualitySummary="AI answer quality rubric is temporarily unavailable.",
                improvementSuggestions=[
                    "Check sentence clarity, include concrete examples, and explain why specific technical choices work."
                ],
                providerError=str(exc),
            )

    @classmethod
    async def analyze_full(cls, request: AnswerAnalysisRequest) -> FullAnswerAnalysisResponse:
        text = request.text.strip()
        ai_content = cls.analyze_ai_content(request)
        writing_patterns = cls.analyze_writing_patterns(request, ai_content)
        plagiarism = await cls.analyze_plagiarism(request)
        originality = cls.build_originality_assessment(request, plagiarism, writing_patterns)
        answer_quality = await cls.analyze_quality(request) if request.includeQuality else None
        return FullAnswerAnalysisResponse(
            wordCount=len(_tokenize(text)),
            characterCount=len(text),
            aiContent=ai_content,
            plagiarism=plagiarism,
            originality=originality,
            writingPatterns=writing_patterns,
            answerQuality=answer_quality,
            analyzedAt=datetime.now(timezone.utc).isoformat(),
        )
