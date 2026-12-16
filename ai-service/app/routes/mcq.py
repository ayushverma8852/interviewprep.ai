import logging
import math
from fastapi import APIRouter, HTTPException, status
from app.models.mcq import McqGenerateRequest, McqGenerateResponse
from app.services.mcq_service import McqService
from app.services.ai_provider import (
    AIProviderConfigurationError,
    AIProviderAuthError,
    AIProviderRateLimitError,
    AIProviderTimeoutError,
    AIProviderError,
)
from app.config.settings import settings

logger = logging.getLogger("ai_service.mcq")

router = APIRouter(prefix="/api/v1/mcq", tags=["MCQ Practice"])


@router.post("/generate", response_model=McqGenerateResponse, status_code=status.HTTP_200_OK)
async def generate_mcqs(request: McqGenerateRequest):
    """
    Generate unique multiple-choice questions with 4 options, verified single answer key,
    and concise explanation using the configured AI provider.
    """
    try:
        questions = await McqService.generate_mcqs(request)
        cleaned_topic = request.topic.strip() if request.topic and request.topic.strip() else None
        return McqGenerateResponse(
            status="success",
            provider=settings.AI_PROVIDER,
            subject=request.subject.strip(),
            difficulty=request.difficulty.strip(),
            topic=cleaned_topic,
            count=len(questions),
            questions=questions,
        )
    except AIProviderConfigurationError as e:
        logger.warning("AI provider configuration error during MCQ generation: %s", e)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(e),
        )
    except AIProviderRateLimitError as e:
        logger.warning("AI provider rate limit exceeded during MCQ generation: %s", e)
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
        logger.warning("AI provider timed out during MCQ generation: %s", e)
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail=str(e),
        )
    except (AIProviderAuthError, AIProviderError) as e:
        logger.error("AI provider failure during MCQ generation: %s", e)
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
        logger.exception("Unexpected error during MCQ generation")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate MCQ questions: {str(e)}",
        )
