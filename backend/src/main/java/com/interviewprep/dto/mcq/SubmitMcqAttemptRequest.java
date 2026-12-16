package com.interviewprep.dto.mcq;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public class SubmitMcqAttemptRequest {

    @Valid
    private List<AnswerEntry> answers;

    @Min(value = 0, message = "timeTakenSeconds cannot be negative")
    private Integer timeTakenSeconds = 0;

    public static class AnswerEntry {
        @NotNull(message = "questionId is required")
        private Long questionId;

        private String selectedOption;

        public AnswerEntry() {}

        public AnswerEntry(Long questionId, String selectedOption) {
            this.questionId = questionId;
            this.selectedOption = selectedOption;
        }

        public Long getQuestionId() { return questionId; }
        public void setQuestionId(Long questionId) { this.questionId = questionId; }

        public String getSelectedOption() { return selectedOption; }
        public void setSelectedOption(String selectedOption) { this.selectedOption = selectedOption; }
    }

    public SubmitMcqAttemptRequest() {}

    public List<AnswerEntry> getAnswers() { return answers; }
    public void setAnswers(List<AnswerEntry> answers) { this.answers = answers; }

    public Integer getTimeTakenSeconds() { return timeTakenSeconds; }
    public void setTimeTakenSeconds(Integer timeTakenSeconds) { this.timeTakenSeconds = timeTakenSeconds; }
}
