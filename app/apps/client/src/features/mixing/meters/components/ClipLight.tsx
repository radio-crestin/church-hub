import { useTranslation } from 'react-i18next'

import { useInfo } from '../../hooks/useInfoLine'
import { useClipped } from '../hooks/useClipped'
import { clearClip } from '../service/meterStore'

interface ClipLightProps {
  stripId: string
  /** The strip's name, for screen readers and the info line. */
  name: string
}

/**
 * The cap above a strip's meter: it fills in `clip` (magenta, never the
 * projector's red) once the strip reaches full scale, and holds until
 * clicked. A 44px hit area on touch.
 */
export function ClipLight({ stripId, name }: ClipLightProps) {
  const { t } = useTranslation('mixing')
  const clipped = useClipped(stripId)
  const infoProps = useInfo(
    clipped
      ? t('meters.clippedInfo', { name })
      : t('meters.clipInfo', { name }),
  )
  return (
    <button
      type="button"
      disabled={!clipped}
      aria-label={
        clipped ? t('meters.clearClip', { name }) : t('meters.noClip', { name })
      }
      data-testid={`mixing-clip-${stripId}`}
      data-clipped={clipped}
      onClick={() => clearClip(stripId)}
      {...infoProps}
      className={`relative h-1.5 w-full shrink-0 rounded-sm outline-none after:absolute after:-inset-x-1 after:-inset-y-2 focus-visible:ring-1 focus-visible:ring-focus [@media(pointer:coarse)]:after:-inset-x-5 [@media(pointer:coarse)]:after:-inset-y-5 ${
        clipped ? 'cursor-pointer bg-clip' : 'cursor-default bg-field'
      }`}
    />
  )
}
