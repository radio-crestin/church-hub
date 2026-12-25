import { useCanPresent } from '~/features/presentation/hooks/useCanPresent'
import { usePresentationState } from '~/features/presentation/hooks/usePresentationState'
import { useCountdownSetting } from './useCountdownSetting'
import { isCountdownShown } from '../utils/isCountdownShown'

/**
 * Whether this user may put a countdown on the screens now: the church uses
 * it, they run the screens, and none is up yet (its own row changes that one).
 */
export function useCanShowCountdown(): boolean {
  const { enabled } = useCountdownSetting()
  const canPresent = useCanPresent()
  const { data: state } = usePresentationState()
  const isUp =
    !state?.isHidden && isCountdownShown(state?.temporaryContent?.countdown)
  return enabled && canPresent && !isUp
}
