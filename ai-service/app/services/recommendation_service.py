from collections import Counter, defaultdict
from typing import Dict, List
from app.models.recommendation import (
    RecommendationRequest,
    RecommendationResponse,
    TopicFrequency,
)


class RecommendationService:
    """
    Derives personalized study and difficulty progression recommendations strictly
    from actual historical interview records supplied by the caller.
    Never invents or fabricates history when none exists.
    """

    @staticmethod
    def analyze_history(request: RecommendationRequest) -> RecommendationResponse:
        entries = request.history
        if request.targetTechnology:
            target = request.targetTechnology.strip().lower()
            filtered = [e for e in entries if e.technology.strip().lower() == target]
            if filtered:
                entries = filtered

        if not entries:
            return RecommendationResponse(
                totalAnalyzed=0,
                averageScore=0.0,
                trendDirection="insufficient_data",
                weakTopics=[],
                recurringMistakes=[],
                recommendedPracticeTopics=[],
                suggestedDifficulty="Beginner",
                summary=(
                    "No completed interview history is available yet. "
                    "Complete at least one interview session to generate personalized topic recommendations."
                ),
            )

        total = len(entries)
        avg_score = round(sum(e.score for e in entries) / total, 1)

        # Trend comparison between earlier half and recent half when >= 2 sessions exist
        if total < 2:
            trend_direction = "baseline"
        else:
            midpoint = total // 2
            earlier_avg = sum(e.score for e in entries[:midpoint]) / max(1, midpoint)
            recent_avg = sum(e.score for e in entries[midpoint:]) / max(1, total - midpoint)
            delta = recent_avg - earlier_avg
            if delta >= 5.0:
                trend_direction = "improving"
            elif delta <= -5.0:
                trend_direction = "declining"
            else:
                trend_direction = "stable"

        weak_counter: Counter[str] = Counter()
        topic_scores: Dict[str, List[int]] = defaultdict(list)
        mistake_counter: Counter[str] = Counter()

        for entry in entries:
            for wt in entry.weakTopics:
                clean = wt.strip()
                if clean:
                    weak_counter[clean] += 1
                    topic_scores[clean].append(entry.score)
            for t in entry.topics:
                clean = t.strip()
                if clean:
                    topic_scores[clean].append(entry.score)
                    if entry.score < 70 and clean not in entry.weakTopics:
                        weak_counter[clean] += 1
            for mc in entry.missedConcepts:
                clean = mc.strip()
                if clean:
                    mistake_counter[clean] += 1

        weak_topics = [
            TopicFrequency(
                name=name,
                occurrences=count,
                averageScore=round(sum(topic_scores[name]) / len(topic_scores[name]), 1)
                if topic_scores[name]
                else None,
            )
            for name, count in weak_counter.most_common(5)
        ]

        recurring_mistakes = [
            TopicFrequency(name=name, occurrences=count)
            for name, count in mistake_counter.most_common(5)
        ]

        recommended_topics: List[str] = []
        seen_rec = set()
        for item in weak_topics:
            if item.name.lower() not in seen_rec:
                seen_rec.add(item.name.lower())
                recommended_topics.append(item.name)
        for item in recurring_mistakes:
            if item.name.lower() not in seen_rec:
                seen_rec.add(item.name.lower())
                recommended_topics.append(item.name)
        recommended_topics = recommended_topics[:5]

        # Difficulty progression based strictly on recent performance (latest 2 sessions)
        recent_slice = entries[-2:]
        recent_avg = sum(e.score for e in recent_slice) / len(recent_slice)
        last_diff = entries[-1].difficulty.strip().capitalize()
        if last_diff not in {"Beginner", "Intermediate", "Advanced"}:
            last_diff = "Intermediate"

        if recent_avg >= 80 and last_diff == "Beginner":
            suggested_difficulty = "Intermediate"
        elif recent_avg >= 80 and last_diff == "Intermediate":
            suggested_difficulty = "Advanced"
        elif recent_avg < 55 and last_diff == "Advanced":
            suggested_difficulty = "Intermediate"
        elif recent_avg < 50 and last_diff == "Intermediate":
            suggested_difficulty = "Beginner"
        else:
            suggested_difficulty = last_diff

        summary_parts = [f"Analyzed {total} session(s) with an average score of {avg_score}%."]
        if trend_direction == "improving":
            summary_parts.append("Your recent scores show measurable upward progress.")
        elif trend_direction == "declining":
            summary_parts.append("Recent scores dipped compared to earlier sessions; revisit foundational gaps.")
        if recommended_topics:
            summary_parts.append(f"Priority practice areas: {', '.join(recommended_topics[:3])}.")
        summary_parts.append(f"Recommended next difficulty: {suggested_difficulty}.")

        return RecommendationResponse(
            totalAnalyzed=total,
            averageScore=avg_score,
            trendDirection=trend_direction,
            weakTopics=weak_topics,
            recurringMistakes=recurring_mistakes,
            recommendedPracticeTopics=recommended_topics,
            suggestedDifficulty=suggested_difficulty,
            summary=" ".join(summary_parts),
        )
