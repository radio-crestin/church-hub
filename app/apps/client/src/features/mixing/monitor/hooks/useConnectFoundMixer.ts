import { useMixingMutation } from '../../hooks/useMixingMutation'
import { connectConsole } from '../../service/connectConsole'
import { connectSavedConsole } from '../../service/connectSavedConsole'
import type { FoundMixer } from '../service/findMixers'

/** Connects a mixer that answered: the saved one it is, else a new one at its address. */
export function useConnectFoundMixer() {
  return useMixingMutation(({ id, kind, host, port }: FoundMixer) =>
    id ? connectSavedConsole(id) : connectConsole({ kind, host, port }),
  )
}
