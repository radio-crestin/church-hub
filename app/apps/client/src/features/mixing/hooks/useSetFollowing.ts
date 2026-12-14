import { useMixingMutation } from './useMixingMutation'
import { setFollowing } from '../service/setFollowing'

/** Pauses the mix following the service, or resumes it. */
export function useSetFollowing() {
  return useMixingMutation(setFollowing)
}
