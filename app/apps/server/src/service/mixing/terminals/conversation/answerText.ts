import type { AgentQuestion } from './types'

/** An ask_user answer as the person's message to the agent: each question with the chosen labels. */
export function answerText(
  questions: AgentQuestion[],
  answers: Record<string, string>,
): string {
  return questions
    .map(
      (question) =>
        `Answer to "${question.question}": ${answers[question.question] ?? '(no answer)'}`,
    )
    .join('\n')
}
