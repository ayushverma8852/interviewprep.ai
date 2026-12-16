import logging
import math
from fastapi import APIRouter, HTTPException, status
from app.models.evaluation import (
    BatchEvaluationRequest,
    BatchEvaluationResponse,
    EvaluationRequest,
    EvaluationResponse,
)
from app.services.evaluation_service import EvaluationService
from app.services.ai_provider import (
    AIProviderConfigurationError,
    AIProviderAuthError,
    AIProviderRateLimitError,
    AIProviderTimeoutError,
    AIProviderError,
)

logger = logging.getLogger("ai_service.evaluation")

router = APIRouter(prefix="/api/v1/evaluation", tags=["Evaluation"])


def _rate_limit_headers(err: AIProviderRateLimitError) -> dict | None:
    headers = {}
    retry_after = getattr(err, "retry_after", None)
    if retry_after and retry_after > 0:
        headers["Retry-After"] = str(max(1, int(math.ceil(retry_after))))
    limit_scope = getattr(err, "limit_scope", None)
    if limit_scope:
        headers["X-RateLimit-Scope"] = str(limit_scope)
    return headers or None


def _map_evaluation_exception(exc: Exception) -> HTTPException:
    if isinstance(exc, AIProviderConfigurationError):
        logger.warning("AI provider configuration error during evaluation: %s", exc)
        return HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    if isinstance(exc, AIProviderRateLimitError):
        logger.warning("AI provider rate limit exceeded during evaluation: %s", exc)
        return HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
            headers=_rate_limit_headers(exc),
        )
    if isinstance(exc, AIProviderTimeoutError):
        logger.warning("AI provider timed out during evaluation: %s", exc)
        return HTTPException(status_code=status.HTTP_504_GATEWAY_TIMEOUT, detail=str(exc))
    if isinstance(exc, (AIProviderAuthError, AIProviderError)):
        logger.error("AI provider failure during evaluation: %s", exc)
        return HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc))
    if isinstance(exc, ValueError):
        logger.warning("Invalid AI provider configuration: %s", exc)
        return HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    logger.exception("Unexpected error during answer evaluation")
    return HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Evaluation failed unexpectedly.")


@router.post("/evaluate", response_model=EvaluationResponse, status_code=status.HTTP_200_OK)
async def evaluate_answer(request: EvaluationRequest):
    """
    Evaluate student's answer against expected concepts and question context.
    """
    if not request.question or not request.question.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Question text cannot be empty.",
        )

    try:
        return await EvaluationService.evaluate_answer(request)
    except Exception as exc:
        raise _map_evaluation_exception(exc) from exc


@router.post("/evaluate-batch", response_model=BatchEvaluationResponse, status_code=status.HTTP_200_OK)
async def evaluate_batch(request: BatchEvaluationRequest):
    """
    Evaluate multiple interview answers in a minimal number of upstream AI calls
    (e.g. all 5 questions in a single Groq request) using the identical 5-pillar rubric.
    """
    for idx, item in enumerate(request.items):
        if not item.question or not item.question.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Question text cannot be empty at item index {idx}.",
            )

    try:
        return await EvaluationService.evaluate_batch(request)
    except Exception as exc:
        raise _map_evaluation_exception(exc) from exc

