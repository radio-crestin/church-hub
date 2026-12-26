import { useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'

/** Opens a virtual mixer's desk, from anywhere in the app. */
export function useOpenVirtualMixer(): (id: string) => void {
  const navigate = useNavigate()
  return useCallback(
    (mixer) =>
      void navigate({
        to: '/mixing',
        search: { view: 'stream', place: 'broadcast', mixer },
      }),
    [navigate],
  )
}
