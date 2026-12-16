from typing import List, Tuple
from app.models.evaluation import (
    BatchEvaluationRequest,
    BatchEvaluationResponse,
    EvaluationRequest,
    EvaluationResponse,
)
from app.services.ai_provider import get_ai_provider
from app.config.settings import settings


class EvaluationService:
    @staticmethod
    async def evaluate_answer(request: EvaluationRequest) -> EvaluationResponse:
        provider = get_ai_provider()
        return await provider.evaluate_answer(
            question=request.question.strip(),
            expected_concepts=request.expectedConcepts,
            student_answer=request.studentAnswer,
            technology=request.technology.strip() if request.technology else "General",
            difficulty=request.difficulty.strip() if request.difficulty else "Intermediate",
        )

    @staticmethod
    async def evaluate_batch(request: BatchEvaluationRequest) -> BatchEvaluationResponse:
        provider = get_ai_provider()
        tech = request.technology.strip() if request.technology else "General"
        diff = request.difficulty.strip() if request.difficulty else "Intermediate"
        items_payload = [
            {
                "questionId": item.questionId,
                "question": item.question.strip(),
                "expectedConcepts": item.expectedConcepts,
                "studentAnswer": item.studentAnswer,
                "difficulty": (item.difficulty.strip() if item.difficulty else diff),
            }
            for item in request.items
        ]
        result: Tuple[List[EvaluationResponse], int] = await provider.evaluate_batch(
            items=items_payload,
            technology=tech,
            difficulty=diff,
        )
        evaluations, ai_calls_made = result
        provider_name = evaluations[0].provider if evaluations else settings.AI_PROVIDER
        return BatchEvaluationResponse(
            evaluations=evaluations,
            provider=provider_name,
            totalItems=len(evaluations),
            aiCallsMade=ai_calls_made,
        )

