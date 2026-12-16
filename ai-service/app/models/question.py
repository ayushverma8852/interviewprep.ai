from pydantic import BaseModel, Field
from typing import List, Optional


class QuestionGenerateRequest(BaseModel):
    technology: str = Field(..., min_length=1, description="Target technology (e.g. Java, Python, JavaScript, React, SQL)")
    difficulty: str = Field(default="Intermediate", min_length=1, description="Difficulty level (Beginner, Intermediate, Advanced)")
    interviewType: str = Field(default="Technical", min_length=1, description="Interview round type (Technical, HR, Mixed)")
    numberOfQuestions: int = Field(default=5, ge=1, le=15, description="Number of questions to generate (1-15)")
    weakTopics: List[str] = Field(default_factory=list, description="Optional weak topics to prioritize in question selection")
    avoidQuestions: List[str] = Field(default_factory=list, description="Optional prior questions to avoid repeating")


class QuestionItem(BaseModel):
    questionId: str = Field(..., min_length=1, description="Unique question identifier")
    questionText: str = Field(..., min_length=10, description="The interview question text")
    topic: str = Field(..., min_length=1, description="Conceptual topic or domain")
    difficulty: str = Field(..., min_length=1, description="Assigned difficulty tier")
    expectedConcepts: List[str] = Field(default_factory=list, description="List of expected keywords/concepts")
    sampleIdealAnswer: Optional[str] = Field(default=None, description="Benchmark model answer for review")


class QuestionGenerateResponse(BaseModel):
    status: str = "success"
    provider: str
    technology: str
    difficulty: str
    interviewType: str
    count: int
    questions: List[QuestionItem]
