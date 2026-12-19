import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { HOSTFX_QUERY_KEY } from '../constants'
import { uploadPlugin } from '../service/uploadPlugin'

/** Installs a plug-in file, with how much of it is sent (0–1) while it uploads. */
export function useInstallPlugin() {
  const queryClient = useQueryClient()
  const [progress, setProgress] = useState(0)
  const mutation = useMutation({
    mutationFn: (file: File) => {
      setProgress(0)
      return uploadPlugin(file, setProgress)
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: HOSTFX_QUERY_KEY }),
  })
  return { ...mutation, progress }
}
