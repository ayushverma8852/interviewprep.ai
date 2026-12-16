import logging
from fastapi import APIRouter, HTTPException, status
from app.models.analysis import (
    AiContentAnalysisResult,
    AnswerAnalysisRequest,
    FullAnswerAnalysisResponse,
    PlagiarismAnalysisResult,
)
from app.services.analysis_service import AnswerAnalysisService

logger = logging.getLogger("ai_service.analysis.routes")

router = APIRouter(prefix="/api/v1/analysis", tags=["Answer Authenticity Analysis"])


@router.post("/ai-content", response_model=AiContentAnalysisResult)
async def analyze_ai_content(request: AnswerAnalysisRequest):
    try:
        return AnswerAnalysisService.analyze_ai_content(request)
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Unexpected error during AI-writing pattern analysis: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to run AI-writing pattern analysis.",
        )


@router.post("/plagiarism", response_model=PlagiarismAnalysisResult)
async def analyze_plagiarism(request: AnswerAnalysisRequest):
    try:
        return await AnswerAnalysisService.analyze_plagiarism(request)
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Unexpected error during online similarity analysis: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to run online plagiarism verification.",
        )


@router.post("/full", response_model=FullAnswerAnalysisResponse)
async def analyze_full(request: AnswerAnalysisRequest):
    try:
        return await AnswerAnalysisService.analyze_full(request)
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Unexpected error during full authenticity analysis: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to complete full answer authenticity analysis.",
        )
