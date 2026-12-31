import { useMutation, useQueryClient } from '@tanstack/react-query'

import { setScheduleItemNote } from '../../service'

interface Variables {
  scheduleId: number
  itemId: number
  note: string
}

/** Saves an entry's note, or a blank screen's text; an empty one removes it. */
export function useSetScheduleItemNote() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ scheduleId, itemId, note }: Variables) =>
      setScheduleItemNote(scheduleId, itemId, note),
    onSuccess: (_, { scheduleId }) =>
      queryClient.invalidateQueries({ queryKey: ['schedule', scheduleId] }),
  })
}
