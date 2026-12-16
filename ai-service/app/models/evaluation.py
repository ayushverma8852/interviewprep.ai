from pydantic import BaseModel, Field, field_validator
from typing import List, Dict, Any, Optional


class EvaluationRequest(BaseModel):
    question: str = Field(..., min_length=3, description="The interview question that was asked")
    expectedConcepts: List[str] = Field(default_factory=list, description="Keywords and concepts expected in the response")
    studentAnswer: str = Field(..., description="The student's submitted response")
    technology: str = Field(default="General", description="The technology stack (e.g. Java, Python, React)")
    difficulty: str = Field(default="Intermediate", description="Optional difficulty context (Beginner, Intermediate, Advanced)")


class BatchEvaluationItemRequest(BaseModel):
    questionId: Optional[str] = Field(default=None, description="Optional identifier to trace item order")
    question: str = Field(..., min_length=3, description="The interview question that was asked")
    expectedConcepts: List[str] = Field(default_factory=list, description="Keywords and concepts expected in the response")
    studentAnswer: str = Field(..., description="The student's submitted response")
    difficulty: Optional[str] = Field(default=None, description="Optional question-specific difficulty")


class BatchEvaluationRequest(BaseModel):
    technology: str = Field(default="General", description="The interview technology track")
    difficulty: str = Field(default="Intermediate", description="Default difficulty context")
    items: List[BatchEvaluationItemRequest] = Field(..., min_length=1, max_length=15)


class EvaluationResponse(BaseModel):
    score: int = Field(..., ge=0, le=100, description="Overall composite rubric score out of 100")
    correctness: int = Field(..., ge=0, le=100, description="Technical accuracy and correctness (0-100, weight 40%)")
    relevance: int = Field(..., ge=0, le=100, description="Direct relevance to the question and technology (0-100, weight 20%)")
    completeness: int = Field(..., ge=0, le=100, description="Coverage of expected concepts and depth (0-100, weight 20%)")
    clarity: int = Field(default=0, ge=0, le=100, description="Structure and understandability of explanation (0-100, weight 10%)")
    practicalUnderstanding: int = Field(default=0, ge=0, le=100, description="Practical reasoning and example usage (0-100, weight 10%)")
    strengths: List[str] = Field(default_factory=list, description="Specific strengths identified in the answer")
    weaknesses: List[str] = Field(default_factory=list, description="Specific areas of weakness or omissions")
    missingConcepts: List[str] = Field(default_factory=list, description="Expected concepts missed or omitted")
    missedConcepts: List[str] = Field(default_factory=list, description="Alias for missingConcepts")
    matchedConcepts: List[str] = Field(default_factory=list, description="Expected concepts successfully covered")
    incorrectConcepts: List[str] = Field(default_factory=list, description="Factual errors or misconceptions in the answer")
    improvements: List[str] = Field(default_factory=list, description="Actionable recommendations for improvement")
    improvementSuggestions: List[str] = Field(default_factory=list, description="Alias for improvements")
    modelAnswer: str = Field(..., min_length=1, description="Benchmark model answer for student study")
    whySuggestedAnswerIsBetter: str = Field(default="", description="Short explanation of why the suggested model answer is stronger")
    explanation: str = Field(default="", description="Detailed explanation of the awarded marks")
    rubricWeights: Dict[str, float] = Field(
        default_factory=lambda: {
            "correctness": 0.40,
            "relevance": 0.20,
            "completeness": 0.20,
            "clarity": 0.10,
            "practicalUnderstanding": 0.10,
        },
        description="Scoring rubric weights applied to compute score"
    )
    provider: str = Field(default="mock", description="AI provider used for evaluation (e.g. groq, gemini, mock)")

    @field_validator("score", "correctness", "relevance", "completeness", "clarity", "practicalUnderstanding", mode="before")
    def validate_percentages(cls, v: Any) -> int:
        if v is None:
            raise ValueError("Score value cannot be None.")
        try:
            val = float(v)
        except (ValueError, TypeError):
            raise ValueError(f"Score must be a numeric value, got: {v}")

        int_val = int(round(val))
        if int_val < 0 or int_val > 100:
            raise ValueError(f"Score value {int_val} is outside the allowed range of 0 to 100.")
        return int_val


class BatchEvaluationResponse(BaseModel):
    evaluations: List[EvaluationResponse]
    provider: str = Field(default="groq")
    totalItems: int
    aiCallsMade: int = Field(default=1, ge=0)

