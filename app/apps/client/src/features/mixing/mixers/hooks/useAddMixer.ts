import { useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'

import { FIND_MIXER_ID } from '../../components/setup/findMixerId'
import { useMixingPanes } from '../../hooks/useMixingPanes'

/** Opens the place where a mixer is added, scrolled to it, on a phone in front of the pane tab open before: every "Add mixer" goes through here. */
export function useAddMixer(): () => void {
  const navigate = useNavigate()
  const { setTab } = useMixingPanes()
  return useCallback(() => {
    setTab('view')
    void navigate({
      to: '/mixing',
      search: { view: 'settings', section: 'devices' },
      hash: FIND_MIXER_ID,
    })
  }, [navigate, setTab])
}
