import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { HostFxNotice } from './HostFxNotice'
import type { SlotRouting } from '../types'

interface SlotNoticesProps {
  slot: SlotRouting
  /** Why the engine doesn't run the slot, in its words. */
  problem: string | null
  canSetup: boolean
  onReapply: () => void
  onRestorePing: () => void
}

/** What needs the operator about a slot: the console lost its routing, a latency ping's loop was left, or the engine can't run it. */
export function SlotNotices({
  slot,
  problem,
  canSetup,
  onReapply,
  onRestorePing,
}: SlotNoticesProps) {
  const { t } = useTranslation('mixing')
  if (slot.state !== 'lost' && !slot.pingLeft && !problem) return null
  return (
    <div className="space-y-2 px-2.5 pt-2.5">
      {slot.state === 'lost' && (
        <HostFxNotice
          testId={`hostfx-lost-${slot.slotId}`}
          action={
            canSetup && (
              <Button
                variant="outline"
                size="sm"
                onClick={onReapply}
                data-testid={`hostfx-reapply-${slot.slotId}`}
                className="max-sm:h-11"
              >
                {t('hostFx.lost.review')}
              </Button>
            )
          }
        >
          <p>
            <span className="font-medium text-fg">{slot.name}</span>{' '}
            {t('hostFx.lost.text')}
          </p>
        </HostFxNotice>
      )}
      {slot.pingLeft && (
        <HostFxNotice
          action={
            canSetup && (
              <Button
                variant="outline"
                size="sm"
                onClick={onRestorePing}
                className="max-sm:h-11"
              >
                {t('hostFx.ping.restore')}
              </Button>
            )
          }
        >
          <p>{t('hostFx.ping.left')}</p>
        </HostFxNotice>
      )}
      {problem && (
        <HostFxNotice>
          <p>{problem}</p>
        </HostFxNotice>
      )}
    </div>
  )
}
