import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { BACKGROUND_MEDIA_QUERY_KEY } from './useBackgroundMediaList'
import { type BackgroundMedia, uploadBackgroundMedia } from '../service'

/**
 * Uploads one file to the gallery; `progress` is the share of the current
 * upload sent (0–1), or null when it can't be counted or nothing is sent.
 */
export function useUploadBackgroundMedia() {
  const queryClient = useQueryClient()
  const [progress, setProgress] = useState<number | null>(null)

  const mutation = useMutation<BackgroundMedia, Error, File>({
    mutationFn: (file) => uploadBackgroundMedia(file, setProgress),
    onSettled: () => setProgress(null),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BACKGROUND_MEDIA_QUERY_KEY })
    },
  })
  return { ...mutation, progress }
}
