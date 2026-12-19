import { Timer, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ActionMenu } from '~/ui/menu'
import type { LiveSlot, SlotRouting } from '../types'
import { formatMs } from '../utils/formatMs'
import { routeText } from '../utils/routeText'

interface SlotHeaderProps {
  slot: SlotRouting
  live: LiveSlot | undefined
  canSetup: boolean
  onMeasure: () => void
  onRemove: () => void
}

/** A slot's title row: its name, its routing in words, the delay its chain adds, and its routing actions. */
export function SlotHeader({
  slot,
  live,
  canSetup,
  onMeasure,
  onRemove,
}: SlotHeaderProps) {
  const { t } = useTranslation('mixing')
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line py-2 pr-2 pl-3.5">
      <h3
        className="text-sm font-semibold text-fg"
        data-testid="hostfx-slot-name"
      >
        {slot.name}
      </h3>
      <p
        className="min-w-0 flex-1 basis-48 text-xs text-fg-hint"
        data-testid="hostfx-slot-route"
      >
        {routeText(slot.request, t, slot.engine)}
      </p>
      {live?.running && live.latencyMs > 0 && (
        <span className="rounded-md bg-field px-1.5 py-0.5 text-xs tabular-nums text-fg-label">
          {t('hostFx.slot.chainDelay', { ms: formatMs(live.latencyMs) })}
        </span>
      )}
      {canSetup && (
        <>
          <Button
            variant="outline"
            size="sm"
            disabled={slot.state !== 'ok'}
            onClick={onMeasure}
            data-testid={`hostfx-measure-${slot.slotId}`}
            className="max-sm:h-11"
          >
            <Timer aria-hidden="true" size={14} strokeWidth={1.75} />
            {t('hostFx.slot.measure')}
          </Button>
          <ActionMenu
            size="compact"
            label={t('hostFx.slot.more', { name: slot.name })}
            testId={`hostfx-slot-more-${slot.slotId}`}
            items={[
              {
                id: 'remove',
                label: t('hostFx.slot.remove'),
                description: t('hostFx.slot.removeHelp'),
                icon: <Trash2 size={18} strokeWidth={1.5} />,
                onSelect: onRemove,
                testId: `hostfx-slot-remove-${slot.slotId}`,
              },
            ]}
          />
        </>
      )}
    </header>
  )
}
