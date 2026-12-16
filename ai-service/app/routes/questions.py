import logging
import math
from fastapi import APIRouter, HTTPException, status
from app.models.question import QuestionGenerateRequest, QuestionGenerateResponse
from app.services.question_service import QuestionService
from app.services.ai_provider import (
    AIProviderConfigurationError,
    AIProviderAuthError,
    AIProviderRateLimitError,
    AIProviderTimeoutError,
    AIProviderError,
)
from app.config.settings import settings

logger = logging.getLogger("ai_service.questions")

router = APIRouter(prefix="/api/v1/questions", tags=["Questions"])


@router.post("/generate", response_model=QuestionGenerateResponse, status_code=status.HTTP_200_OK)
async def generate_questions(request: QuestionGenerateRequest):
    """
    Generate technology-specific interview questions using the configured AI provider.
    """
    try:
        questions = await QuestionService.generate_questions(request)
        return QuestionGenerateResponse(
            status="success",
            provider=settings.AI_PROVIDER,
            technology=request.technology,
            difficulty=request.difficulty,
            interviewType=request.interviewType,
            count=len(questions),
            questions=questions,
        )
    except AIProviderConfigurationError as e:
        logger.warning("AI provider configuration error during question generation: %s", e)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(e),
        )
    except AIProviderRateLimitError as e:
        logger.warning("AI provider rate limit exceeded during question generation: %s", e)
        retry_after = getattr(e, "retry_after", None)
        headers = {}
        if retry_after and retry_after > 0:
            headers["Retry-After"] = str(max(1, int(math.ceil(retry_after))))
        limit_scope = getattr(e, "limit_scope", None)
        if limit_scope:
            headers["X-RateLimit-Scope"] = str(limit_scope)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(e),
            headers=headers or None,
        )
    except AIProviderTimeoutError as e:
        logger.warning("AI provider timed out during question generation: %s", e)
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail=str(e),
        )
    except (AIProviderAuthError, AIProviderError) as e:
        logger.error("AI provider failure during question generation: %s", e)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(e),
        )
    except ValueError as e:
        logger.warning("Invalid AI provider configuration: %s", e)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(e),
        )
    except Exception as e:
        logger.exception("Unexpected error during question generation")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate questions: {str(e)}",
        )
