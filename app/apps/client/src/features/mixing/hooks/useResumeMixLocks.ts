import { useMixingMutation } from './useMixingMutation'
import { resumeMixLocks } from '../service/resumeMixLocks'

/** Gives held controls back to automation. */
export function useResumeMixLocks() {
  return useMixingMutation(resumeMixLocks)
}
