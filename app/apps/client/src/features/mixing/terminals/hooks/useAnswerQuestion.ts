import { useMutation, useQueryClient } from '@tanstack/react-query'

import { mixingRequest } from '../../service/mixingRequest'
import { TERMINALS_QUERY_KEY } from '../constants'

/** Answers an agent's ask_user question from outside its chat (POST /api/mixing/terminals/{id}/answer). */
export function useAnswerQuestion(terminalId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (answer: {
      requestId: string
      answers: Record<string, string>
    }) =>
      mixingRequest<{ answered: true }>(
        `terminals/${terminalId}/answer`,
        answer,
      ),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: TERMINALS_QUERY_KEY }),
  })
}
