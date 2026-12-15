import { useState } from 'react'

import { useMixingMutation } from './useMixingMutation'
import { applyMixValues } from '../service/applyMixValues'
import type { MixValue } from '../types'

export interface PendingWrite {
  value: MixValue
  /** The setting's name and the value asked for, as the confirmation says them. */
  name: string
  valueText: string
}

/**
 * Routing, preamp gain and 48 V: written to the console at once, in every
 * scene, only after the person confirms; never kept in a mix.
 */
export function useConfirmedWrite() {
  const [pending, setPending] = useState<PendingWrite | null>(null)
  const apply = useMixingMutation((value: MixValue) =>
    applyMixValues([value], true),
  )
  const confirm = () => {
    if (pending) apply.mutate(pending.value)
    setPending(null)
  }
  return { pending, ask: setPending, confirm, cancel: () => setPending(null) }
}
