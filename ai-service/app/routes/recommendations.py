from fastapi import APIRouter, status
from app.models.recommendation import RecommendationRequest, RecommendationResponse
from app.services.recommendation_service import RecommendationService

router = APIRouter(prefix="/api/v1/recommendations", tags=["Recommendations"])


@router.post("/analyze", response_model=RecommendationResponse, status_code=status.HTTP_200_OK)
async def analyze_recommendations(request: RecommendationRequest):
    """
    Analyze historical interview performance to surface weak topics, recurring missed
    concepts, trend direction, and suggested next difficulty level.
    """
    return RecommendationService.analyze_history(request)
