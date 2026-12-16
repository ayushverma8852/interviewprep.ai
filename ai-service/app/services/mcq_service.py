from typing import List
from app.models.mcq import McqGenerateRequest, McqQuestionItem
from app.services.ai_provider import get_ai_provider


class McqService:
    @staticmethod
    async def generate_mcqs(request: McqGenerateRequest) -> List[McqQuestionItem]:
        provider = get_ai_provider()
        cleaned_topic = request.topic.strip() if request.topic and request.topic.strip() else None
        return await provider.generate_mcqs(
            subject=request.subject.strip(),
            difficulty=request.difficulty.strip(),
            number_of_questions=request.numberOfQuestions,
            topic=cleaned_topic,
            avoid_questions=request.avoidQuestions,
        )
