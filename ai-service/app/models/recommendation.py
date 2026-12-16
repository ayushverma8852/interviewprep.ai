from pydantic import BaseModel, Field
from typing import List, Optional


class InterviewHistoryEntry(BaseModel):
    technology: str = Field(..., min_length=1)
    difficulty: str = Field(default="Intermediate")
    score: int = Field(..., ge=0, le=100)
    topics: List[str] = Field(default_factory=list)
    weakTopics: List[str] = Field(default_factory=list)
    missedConcepts: List[str] = Field(default_factory=list)
    date: Optional[str] = None


class RecommendationRequest(BaseModel):
    history: List[InterviewHistoryEntry] = Field(default_factory=list)
    targetTechnology: Optional[str] = None


class TopicFrequency(BaseModel):
    name: str
    occurrences: int
    averageScore: Optional[float] = None


class RecommendationResponse(BaseModel):
    totalAnalyzed: int
    averageScore: float
    trendDirection: str
    weakTopics: List[TopicFrequency] = Field(default_factory=list)
    recurringMistakes: List[TopicFrequency] = Field(default_factory=list)
    recommendedPracticeTopics: List[str] = Field(default_factory=list)
    suggestedDifficulty: str
    summary: str
