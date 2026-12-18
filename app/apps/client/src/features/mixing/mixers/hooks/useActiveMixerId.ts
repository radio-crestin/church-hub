import { useMixers } from './useMixers'

/** The chosen console's id: where changes go, and the only mixer whose changes can be undone now; null with none. */
export function useActiveMixerId(): string | null {
  const { data } = useMixers()
  return data?.find((mixer) => mixer.active)?.id ?? null
}
