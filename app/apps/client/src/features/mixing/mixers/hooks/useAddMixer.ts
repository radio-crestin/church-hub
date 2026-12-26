import { useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'

/** Opens the place where a mixer is added: every "Add mixer" goes through here. */
export function useAddMixer(): () => void {
  const navigate = useNavigate()
  return useCallback(
    () =>
      void navigate({
        to: '/mixing',
        search: { view: 'settings', section: 'devices' },
      }),
    [navigate],
  )
}
