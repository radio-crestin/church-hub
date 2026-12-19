import { useCallback, useState } from 'react'

import type { ParamWrite } from '../../components/detail/paramWrite'
import type { MixParamInfo, MixParamValue } from '../../types'

interface PendingWrite {
  info: MixParamInfo
  value: MixParamValue
}

/**
 * A write held until the operator confirms it: for settings that drop the
 * console's sound or connection (sample rate, USB channels, mixer name).
 * `ask` takes the write's place; `confirm` sends it, `cancel` drops it.
 */
export function useConfirmedWrite(onWrite: ParamWrite) {
  const [pending, setPending] = useState<PendingWrite | null>(null)
  const ask = useCallback<ParamWrite>((info, value) => {
    if (info.value !== value) setPending({ info, value })
  }, [])
  const confirm = useCallback(() => {
    if (pending) onWrite(pending.info, pending.value)
    setPending(null)
  }, [onWrite, pending])
  const cancel = useCallback(() => setPending(null), [])
  return { pending, ask, confirm, cancel }
}
