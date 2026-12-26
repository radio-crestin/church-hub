import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { getFileTiming, setFileTiming } from '../service/songMusic'
import { songMusicKeys } from '../service/songMusicKeys'

/**
 * When each slide of a file's song shows. `repeats` tries another number of
 * them, whose times are kept only once saved.
 */
export function useFileTiming(fileId: number, repeats?: number) {
  const queryClient = useQueryClient()

  const timing = useQuery({
    queryKey: songMusicKeys.timing(fileId, repeats),
    queryFn: () => getFileTiming(fileId, repeats),
    placeholderData: keepPreviousData,
    // Read again each time it opens: the song may have been edited since.
    gcTime: 0,
  })
  const save = useMutation({
    mutationFn: (input: {
      verseTimes: number[] | null
      repeats: number | null
    }) => setFileTiming(fileId, input),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: songMusicKeys.links }),
  })
  return { timing, save }
}
