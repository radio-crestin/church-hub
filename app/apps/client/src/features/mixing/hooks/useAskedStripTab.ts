import { useNavigate, useSearch } from '@tanstack/react-router'
import { useEffect } from 'react'

import { stripTabSetting } from '../utils/mixingSettings'

/** A link to the console's effects or outputs (`/mixing?strips=effects`): the desk goes to that tab, as if it was pressed. */
export function useAskedStripTab() {
  const { strips } = useSearch({ from: '/mixing/' })
  const navigate = useNavigate({ from: '/mixing/' })
  useEffect(() => {
    if (!strips) return
    stripTabSetting.set(strips)
    void navigate({
      search: (prev) => ({ ...prev, strips: undefined }),
      replace: true,
    })
  }, [strips, navigate])
}
