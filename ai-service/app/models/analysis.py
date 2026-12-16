from pydantic import BaseModel, Field, field_validator
from typing import List, Literal, Optional


class AnswerAnalysisRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=25000, description="Submitted candidate answer text")
    questionText: Optional[str] = Field(
        default=None,
        max_length=2000,
        description="Optional interview question context for relevance & quality evaluation"
    )
    technology: Optional[str] = Field(
        default=None,
        max_length=100,
        description="Optional technology/subject context"
    )
    includeQuality: bool = Field(
        default=True,
        description="Whether to run AI quality scoring (set false when interview technical evaluation already ran)"
    )

    @field_validator("text")
    @classmethod
    def validate_non_empty_text(cls, value: str) -> str:
        cleaned = (value or "").strip()
        if not cleaned:
            raise ValueError("Submitted answer text cannot be empty or whitespace only.")
        return cleaned


class AiContentPatternItem(BaseModel):
    category: str
    title: str
    severity: Literal["low", "moderate", "high"]
    description: str
    explanation: str
    examples: List[str] = Field(default_factory=list)


class StylometricMetrics(BaseModel):
    wordCount: int
    sentenceCount: int
    averageSentenceLength: float
    sentenceLengthStdDev: float
    lexicalDiversity: float
    repeatedStarterRatio: float
    repeatedPhraseCount: int = 0
    formalPhraseCount: int
    consistencyDrift: float = 0.0


class AiContentAnalysisResult(BaseModel):
    available: bool = True
    insufficientEvidence: bool = False
    estimatedAiPatternScore: Optional[int] = Field(default=None, ge=0, le=100)
    estimatedAiLikelihood: Optional[int] = Field(default=None, ge=0, le=100)
    estimatedHumanWriting: Optional[int] = Field(default=None, ge=0, le=100)
    confidenceLevel: Literal["Insufficient Evidence", "Low", "Moderate"] = "Insufficient Evidence"
    detectedPatterns: List[AiContentPatternItem] = Field(default_factory=list)
    repeatedPhrases: List[str] = Field(default_factory=list)
    repetitiveStructuresDetected: bool = False
    genericFormalExpressionsDetected: bool = False
    uniformSentenceStructureDetected: bool = False
    interpretation: str
    methodologyNote: str
    disclaimer: str
    metrics: StylometricMetrics


class MatchedPassageItem(BaseModel):
    passage: str
    matchType: Literal["EXACT", "APPROXIMATE"]
    similarityScore: float = Field(..., ge=0, le=100)
    sourceUrl: Optional[str] = None
    sourceTitle: Optional[str] = None
    contentType: Literal["SEARCH_SNIPPET", "PAGE_CONTENT"] = "SEARCH_SNIPPET"


class PlagiarismSourceItem(BaseModel):
    title: str
    url: str
    snippet: str
    similarityScore: float = Field(..., ge=0, le=100)
    matchType: Literal["EXACT", "APPROXIMATE"]
    contentType: Literal["SEARCH_SNIPPET", "PAGE_CONTENT"] = "SEARCH_SNIPPET"
    verified: bool = True


class PlagiarismAnalysisResult(BaseModel):
    available: bool
    provider: str
    statusMessage: str
    similarityPercentage: Optional[float] = Field(default=None, ge=0, le=100)
    similarityCalculationExplanation: str = ""
    snippetVerificationNote: str = ""
    checkedPassageCount: int = 0
    totalCandidatePassages: int = 0
    exactMatchCount: int = 0
    approximateMatchCount: int = 0
    matchedPassages: List[MatchedPassageItem] = Field(default_factory=list)
    unmatchedPassages: List[str] = Field(default_factory=list)
    sources: List[PlagiarismSourceItem] = Field(default_factory=list)
    unverifiedSources: List[str] = Field(default_factory=list)
    disclaimer: str


class OriginalityAnalysisResult(BaseModel):
    verifiedOnlineCheck: bool = False
    estimatedOriginalityPercentage: Optional[float] = Field(default=None, ge=0, le=100)
    similarityPercentage: Optional[float] = Field(default=None, ge=0, le=100)
    potentiallyOriginalPassages: List[str] = Field(default_factory=list)
    potentiallyCopiedPassages: List[MatchedPassageItem] = Field(default_factory=list)
    sourceReferences: List[str] = Field(default_factory=list)
    assessmentSummary: str
    limitations: str


class WritingPatternAnalysisResult(BaseModel):
    sentenceStructure: str
    vocabularyPatterns: str
    repetition: str
    repeatedPhrases: List[str] = Field(default_factory=list)
    genericExplanations: str
    naturalLanguageVariation: str
    writingConsistency: str
    personalExamplesAndReasoning: str
    patterns: List[AiContentPatternItem] = Field(default_factory=list)


class AnswerQualityResult(BaseModel):
    available: bool = True
    grammarAndClarityScore: Optional[int] = Field(default=None, ge=0, le=100)
    technicalCorrectnessScore: Optional[int] = Field(default=None, ge=0, le=100)
    relevanceScore: Optional[int] = Field(default=None, ge=0, le=100)
    completenessScore: Optional[int] = Field(default=None, ge=0, le=100)
    overallQualitySummary: str
    improvementSuggestions: List[str] = Field(default_factory=list)
    providerError: Optional[str] = None


class FullAnswerAnalysisResponse(BaseModel):
    wordCount: int
    characterCount: int
    aiContent: Optional[AiContentAnalysisResult] = None
    plagiarism: Optional[PlagiarismAnalysisResult] = None
    originality: Optional[OriginalityAnalysisResult] = None
    writingPatterns: Optional[WritingPatternAnalysisResult] = None
    answerQuality: Optional[AnswerQualityResult] = None
    analyzedAt: str
