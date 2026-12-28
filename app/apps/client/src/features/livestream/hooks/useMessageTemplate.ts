import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { getMessageTemplate, saveMessageTemplate } from '../service/message'

export const TEMPLATE_KEY = ['livestream', 'message-template']

/** The church's text for the message that shares a livestream. */
export function useMessageTemplate() {
  const queryClient = useQueryClient()
  const { data } = useQuery({
    queryKey: TEMPLATE_KEY,
    queryFn: getMessageTemplate,
  })
  const save = useMutation({
    mutationFn: saveMessageTemplate,
    onSuccess: (saved) => {
      queryClient.setQueryData(TEMPLATE_KEY, saved)
      return queryClient.invalidateQueries({
        queryKey: ['livestream', 'message'],
      })
    },
  })
  return { ...data, save }
}
