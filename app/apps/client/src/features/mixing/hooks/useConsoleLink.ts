import { useNavigate, useSearch } from '@tanstack/react-router'
import { useEffect } from 'react'

import { openMixerSetting, stripTabSetting } from '../utils/mixingSettings'

/**
 * A link to something of the console's shows the console, whichever mixer was
 * open last: its effects or outputs (`/mixing?strips=effects`, the desk goes
 * to that tab as if it was pressed), all its meters or its own snapshots
 * (`?dialog=meters`).
 */
export function useConsoleLink() {
  const { strips, dialog } = useSearch({ from: '/mixing/' })
  const navigate = useNavigate({ from: '/mixing/' })
  const isConsoles = !!strips || dialog === 'meters' || dialog === 'snapshots'
  useEffect(() => {
    if (isConsoles) openMixerSetting.set(null)
    if (!strips) return
    stripTabSetting.set(strips)
    void navigate({
      search: (prev) => ({ ...prev, strips: undefined }),
      replace: true,
    })
  }, [isConsoles, strips, navigate])
}
