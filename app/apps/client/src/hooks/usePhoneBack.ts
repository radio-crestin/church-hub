import { useCanGoBack, useRouter } from '@tanstack/react-router'
import { useCallback } from 'react'

import { useIsPhone } from './useIsPhone'

/**
 * A page's Back on a phone: where the user came from (a list, a program, a
 * search), as the phone's own back gesture goes; with no page before it in
 * the app (a deep link, a fresh start), `fallback`, the page's parent. On a
 * larger screen always `fallback`, the way back the header names.
 */
export function usePhoneBack(fallback: () => void): () => void {
  const isPhone = useIsPhone()
  const canGoBack = useCanGoBack()
  const router = useRouter()
  return useCallback(() => {
    if (isPhone && canGoBack) router.history.back()
    else fallback()
  }, [isPhone, canGoBack, router, fallback])
}
