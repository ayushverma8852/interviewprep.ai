import json
import re
from typing import Any, Dict, List, Optional, Set, Tuple

# Documented 5-pillar evaluation scoring rubric (weights sum to 1.00)
RUBRIC_WEIGHTS: Dict[str, float] = {
    "correctness": 0.40,
    "relevance": 0.20,
    "completeness": 0.20,
    "clarity": 0.10,
    "practicalUnderstanding": 0.10,
}

EMPTY_ANSWER_MARKERS = {"", "[no response provided]", "n/a", "na", "none", "skip", "skipped"}

STOPWORDS: Set[str] = {
    "a", "an", "and", "are", "as", "at", "be", "by", "do", "does", "explain",
    "for", "from", "how", "in", "is", "it", "of", "on", "or", "the", "to",
    "what", "when", "where", "which", "why", "with", "you", "your",
}


def is_empty_answer(student_answer: Optional[str]) -> bool:
    if not student_answer:
        return True
    cleaned = " ".join(student_answer.strip().lower().split())
    return cleaned in EMPTY_ANSWER_MARKERS


def clamp_score(value: Any, default: int = 0) -> int:
    if value is None:
        return default
    try:
        numeric = float(value)
    except (TypeError, ValueError):
        return default
    return max(0, min(100, int(round(numeric))))


def compute_weighted_score(
    correctness: int,
    relevance: int,
    completeness: int,
    clarity: int,
    practical_understanding: int,
) -> Tuple[int, int, int]:
    """
    Compute the composite score deterministically from the 5-pillar rubric:
      - Technical correctness: 40%
      - Relevance: 20%
      - Completeness: 20%
      - Clarity: 10%
      - Practical understanding: 10%

    Also enforces relevance-gating: completely off-topic answers (relevance <= 20)
    cannot receive inflated correctness or composite scores.
    Returns (composite_score, adjusted_correctness, adjusted_completeness).
    """
    c = clamp_score(correctness)
    r = clamp_score(relevance)
    comp = clamp_score(completeness)
    cl = clamp_score(clarity)
    pu = clamp_score(practical_understanding)

    if r <= 20:
        c = min(c, 25)
        comp = min(comp, 25)

    weighted = (
        c * RUBRIC_WEIGHTS["correctness"]
        + r * RUBRIC_WEIGHTS["relevance"]
        + comp * RUBRIC_WEIGHTS["completeness"]
        + cl * RUBRIC_WEIGHTS["clarity"]
        + pu * RUBRIC_WEIGHTS["practicalUnderstanding"]
    )
    composite = max(0, min(100, int(round(weighted))))

    if r <= 20:
        composite = min(composite, 25)

    return composite, c, comp


def extract_json_payload(raw_text: str) -> Any:
    """
    Parse JSON from LLM output safely, handling markdown code fences or
    incidental leading/trailing prose around a JSON object or array.
    """
    if not raw_text or not str(raw_text).strip():
        raise ValueError("Empty response content from AI provider.")

    text = str(raw_text).strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].lstrip().startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()

    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    # Attempt targeted extraction of outermost JSON object or array
    obj_start = text.find("{")
    arr_start = text.find("[")
    candidates: List[str] = []

    if obj_start != -1 and (arr_start == -1 or obj_start < arr_start):
        obj_end = text.rfind("}")
        if obj_end > obj_start:
            candidates.append(text[obj_start : obj_end + 1])
    if arr_start != -1:
        arr_end = text.rfind("]")
        if arr_end > arr_start:
            candidates.append(text[arr_start : arr_end + 1])

    for candidate in candidates:
        try:
            return json.loads(candidate)
        except json.JSONDecodeError:
            continue

    raise ValueError("AI provider response did not contain valid JSON.")


def ensure_str_list(value: Any) -> List[str]:
    if value is None:
        return []
    if isinstance(value, list):
        seen: Set[str] = set()
        cleaned: List[str] = []
        for item in value:
            s = str(item).strip()
            if s and s.lower() not in seen:
                seen.add(s.lower())
                cleaned.append(s)
        return cleaned
    text = str(value).strip()
    return [text] if text else []


def reconcile_concepts(
    expected_concepts: List[str],
    matched_raw: Any,
    missing_raw: Any,
) -> Tuple[List[str], List[str]]:
    """
    Ensure matchedConcepts and missingConcepts are clean, deduplicated,
    disjoint, and cover any expected concepts when provided.
    """
    matched = ensure_str_list(matched_raw)
    matched_lower = {m.lower() for m in matched}

    missing = [m for m in ensure_str_list(missing_raw) if m.lower() not in matched_lower]
    missing_lower = {m.lower() for m in missing}

    for expected in ensure_str_list(expected_concepts):
        low = expected.lower()
        if low not in matched_lower and low not in missing_lower:
            missing.append(expected)
            missing_lower.add(low)

    return matched, missing


def _tokenize_question(text: str) -> Set[str]:
    tokens = re.findall(r"[a-z0-9_+#.-]+", text.lower())
    normalized: Set[str] = set()
    for t in tokens:
        if len(t) <= 2 or t in STOPWORDS:
            continue
        if len(t) > 4 and t.endswith("s") and not t.endswith("ss"):
            t = t[:-1]
        normalized.add(t)
    return normalized


def is_similar_question(candidate_text: str, existing_texts: List[str], threshold: float = 0.72) -> bool:
    """
    Detect exact, punctuation-normalized, and high-overlap paraphrased duplicates.
    """
    norm_candidate = " ".join(re.findall(r"[a-z0-9_+#]+", candidate_text.lower()))
    if not norm_candidate:
        return True

    cand_tokens = _tokenize_question(candidate_text)
    for existing in existing_texts:
        norm_existing = " ".join(re.findall(r"[a-z0-9_+#]+", existing.lower()))
        if norm_candidate == norm_existing:
            return True

        existing_tokens = _tokenize_question(existing)
        if cand_tokens and existing_tokens:
            intersection = cand_tokens & existing_tokens
            union = cand_tokens | existing_tokens
            jaccard = len(intersection) / len(union)
            overlap = len(intersection) / min(len(cand_tokens), len(existing_tokens))
            if len(intersection) >= 4 and (jaccard >= threshold or overlap >= 0.85):
                return True

    return False


def build_empty_evaluation_payload(
    question: str,
    expected_concepts: List[str],
    technology: str,
    provider_name: str,
    model_answer: Optional[str] = None,
) -> Dict[str, Any]:
    clean_concepts = ensure_str_list(expected_concepts)
    concept_summary = ", ".join(clean_concepts[:4]) if clean_concepts else "core concepts and practical examples"
    benchmark = (model_answer or "").strip() or (
        f"A complete {technology} response to '{question}' should clearly define the concept, "
        f"explain the underlying mechanism ({concept_summary}), and provide a concise practical example."
    )
    return {
        "score": 0,
        "correctness": 0,
        "relevance": 0,
        "completeness": 0,
        "clarity": 0,
        "practicalUnderstanding": 0,
        "strengths": [],
        "weaknesses": ["No answer was submitted for this question."],
        "missingConcepts": clean_concepts,
        "missedConcepts": clean_concepts,
        "matchedConcepts": [],
        "incorrectConcepts": [],
        "improvements": [
            f"Address the question directly by explaining: {concept_summary}.",
            "Include a short real-world code snippet or practical scenario to demonstrate understanding.",
        ],
        "improvementSuggestions": [
            f"Address the question directly by explaining: {concept_summary}.",
            "Include a short real-world code snippet or practical scenario to demonstrate understanding.",
        ],
        "modelAnswer": benchmark,
        "whySuggestedAnswerIsBetter": (
            "The suggested answer directly addresses the prompt, covers the key technical mechanisms, "
            "and grounds the explanation with a concrete example, whereas no response was provided."
        ),
        "explanation": (
            "Awarded 0/100 because the submitted answer was empty. "
            "Scoring follows the 5-pillar rubric (40% correctness, 20% relevance, 20% completeness, 10% clarity, 10% practical understanding)."
        ),
        "rubricWeights": RUBRIC_WEIGHTS,
        "provider": provider_name,
    }
