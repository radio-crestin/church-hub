import { useMutation } from '@tanstack/react-query'

import { usePresentationState } from '~/features/presentation/hooks/usePresentationState'
import { showShareQr } from '../service/sharedScreensApi'

/**
 * Whether the screen shows its live link as a QR code instead of its
 * content, and turning that on or off; every window sees it through the
 * presentation state.
 */
export function useShareQr(screenId: number) {
  const { data: state } = usePresentationState()
  const toggle = useMutation({
    mutationFn: (shown: boolean) => showShareQr(screenId, shown),
  })
  return { shown: Boolean(state?.shareQr?.[screenId]), toggle }
}
