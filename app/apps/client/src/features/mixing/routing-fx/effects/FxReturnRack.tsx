import { FxRack } from './FxRack'
import { fxSlotOfReturn } from './fxSlotOfReturn'
import { useMixerTraits } from '../../hooks/useMixerTraits'
import type { StripTarget } from '../../types'

interface FxReturnRackProps {
  /** The selected strip: the rack shows only for an FX return. */
  strip: StripTarget
  disabled?: boolean
}

/** The effect an FX return brings back, for the Detail pane: nothing for any other strip. */
export function FxReturnRack({ strip, disabled }: FxReturnRackProps) {
  const family = useMixerTraits()?.family
  const slot = fxSlotOfReturn(family, strip)
  return slot === null ? null : <FxRack number={slot} disabled={disabled} />
}
