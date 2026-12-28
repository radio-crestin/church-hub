import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'

import { FIND_MIXER_ID } from './findMixerId'

/**
 * Takes "Find a mixer" out of the page's address once the page scrolled to
 * it: left and opened again, the page stays where it was scrolled since, and
 * the next "Add mixer" scrolls there again.
 */
export function useFindMixerOnce(): void {
  const navigate = useNavigate()
  // The router scrolls as it sets this one, before the effect.
  const hash = useRouterState({ select: (s) => s.resolvedLocation?.hash })
  useEffect(() => {
    if (hash !== FIND_MIXER_ID) return
    void navigate({ to: '.', search: true, replace: true, resetScroll: false })
  }, [hash, navigate])
}
