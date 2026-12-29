import { useMixers } from '../../hooks/useMixers'
import { isUnnamed } from '../utils/mixerName'

/** The name people gave a virtual mixer; null for the ready-made one until it is renamed: each place has its own words for that. */
export function useVirtualMixerName(id: string | null): string | null {
  const { data } = useMixers()
  const mixer = data?.find((one) => one.id === id)
  return mixer && !isUnnamed(mixer) ? mixer.name : null
}
