from pydantic import BaseModel, Field
from typing import List, Literal, Optional


class McqGenerateRequest(BaseModel):
    subject: str = Field(
        ...,
        min_length=1,
        description="Target language or CS subject (e.g. Java, Python, C, C++, SQL, JavaScript, DSA, DBMS, Operating Systems, Computer Networks)",
    )
    difficulty: str = Field(
        default="Intermediate",
        min_length=1,
        description="Difficulty level (Beginner, Intermediate, Advanced)",
    )
    numberOfQuestions: int = Field(
        default=10,
        ge=1,
        le=30,
        description="Number of MCQ questions to generate (1-30)",
    )
    topic: Optional[str] = Field(
        default=None,
        description="Optional topic or subtopic focus within the selected subject",
    )
    avoidQuestions: List[str] = Field(
        default_factory=list,
        description="Optional existing questions to avoid repeating",
    )


class McqQuestionItem(BaseModel):
    questionId: str = Field(..., min_length=1, description="Unique MCQ identifier")
    questionText: str = Field(..., min_length=10, description="MCQ prompt text")
    optionA: str = Field(..., min_length=1, description="Option A")
    optionB: str = Field(..., min_length=1, description="Option B")
    optionC: str = Field(..., min_length=1, description="Option C")
    optionD: str = Field(..., min_length=1, description="Option D")
    correctOption: Literal["A", "B", "C", "D"] = Field(
        ...,
        description="Single valid option key (A, B, C, or D)",
    )
    explanation: str = Field(
        ...,
        min_length=10,
        description="Clear explanation justifying the correct option",
    )
    topic: str = Field(..., min_length=1, description="Topic or category")
    difficulty: str = Field(..., min_length=1, description="Assigned difficulty tier")


class McqGenerateResponse(BaseModel):
    status: str = "success"
    provider: str
    subject: str
    difficulty: str
    topic: Optional[str] = None
    count: int
    questions: List[McqQuestionItem]
