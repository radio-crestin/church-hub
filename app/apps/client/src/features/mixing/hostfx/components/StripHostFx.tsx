import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { HostFxSlots } from './HostFxSlots'
import { useMixerTraits } from '../../hooks/useMixerTraits'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import type { StripTarget } from '../../types'
import { useHostFxRouting } from '../hooks/useHostFxRouting'
import { canFeedSlot, slotIsOnStrip } from '../utils/slotIsOnStrip'

/** In a strip's panel, under the mixer's own devices: the effects this computer adds to it, and the way to add some. Nothing on a strip that can have none. */
export function StripHostFx({ strip }: { strip: StripTarget }) {
  const { t } = useTranslation('mixing')
  const { isConnected, canSetup } = useMixingConsole()
  const hasHostFx = useMixerTraits()?.hostFx !== false
  const { data: routing } = useHostFxRouting(hasHostFx)
  const [isAdding, setIsAdding] = useState(false)
  const hasSlots = routing?.slots.some((slot) =>
    slotIsOnStrip(slot.request, strip),
  )
  const canAdd = isConnected && canSetup && canFeedSlot(strip)
  if (!hasHostFx || (!hasSlots && !canAdd)) return null
  return (
    <section
      aria-label={t('hostFx.title')}
      className="flex shrink-0 flex-col gap-2"
      data-testid="mixing-detail-hostfx"
    >
      <div className="flex min-h-9 flex-wrap items-center gap-2">
        <h3 className="min-w-0 flex-1 text-sm font-medium text-fg">
          {t('hostFx.title')}
        </h3>
        {canAdd && (
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5! px-2! max-md:h-11"
            onClick={() => setIsAdding(true)}
            data-testid="mixing-detail-hostfx-add"
          >
            <Plus aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
            {t('hostFx.addHere')}
          </Button>
        )}
      </div>
      <HostFxSlots
        strip={strip}
        isAdding={isAdding}
        onAddingDone={() => setIsAdding(false)}
      />
    </section>
  )
}
