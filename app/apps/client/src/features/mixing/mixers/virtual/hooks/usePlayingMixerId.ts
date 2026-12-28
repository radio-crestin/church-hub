import { useMixers } from '../../hooks/useMixers'
import { VIRTUAL_MIXER } from '../../types'

/** The virtual mixer that plays when switched on: the one links from other pages open. */
export function usePlayingMixerId(): string {
  const { data } = useMixers()
  return data?.find((mixer) => mixer.virtual?.playing)?.id ?? VIRTUAL_MIXER.id
}
