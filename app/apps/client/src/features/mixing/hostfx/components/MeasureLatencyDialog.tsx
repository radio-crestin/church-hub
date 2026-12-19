import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { HostFxDialog } from './HostFxDialog'
import { RoutingChanges } from './RoutingChanges'
import { callMixingTool } from '../../agents/service/callMixingTool'
import type { PlanText } from '../../types'
import { hostFxKey } from '../constants'
import { useHostFxAction } from '../hooks/useHostFxAction'
import type { RoutingChange, SlotPing, SlotRouting } from '../types'
import { formatMs } from '../utils/formatMs'
import { hostFxErrorText } from '../utils/hostFxErrorText'

interface MeasureLatencyDialogProps {
  slot: SlotRouting
  onClose: () => void
}

/**
 * "Measure latency": the loop it sets for about a second (the return muted
 * so nobody hears the ping), then the round trip through the console and
 * both USB directions. The console is always put back, even when it fails.
 */
export function MeasureLatencyDialog({
  slot,
  onClose,
}: MeasureLatencyDialogProps) {
  const { t } = useTranslation('mixing')
  const plan = useQuery({
    queryKey: hostFxKey('ping-plan', slot.slotId),
    queryFn: () =>
      callMixingTool<{ changes: RoutingChange[]; notes: PlanText[] }>(
        'host_fx_ping_routing',
        { slotId: slot.slotId, action: 'plan' },
      ),
    gcTime: 0,
  })
  const ping = useHostFxAction<object, SlotPing>('host_fx_ping_routing')
  const result = ping.data?.latency
  const error = plan.error ?? ping.error

  return (
    <HostFxDialog
      title={t('hostFx.measure.title', { name: slot.name })}
      description={t('hostFx.measure.description')}
      onClose={ping.isPending ? () => undefined : onClose}
      testId="hostfx-measure-dialog"
      footer={
        result ? (
          <Button onClick={onClose} className="max-sm:h-11">
            {t('hostFx.done')}
          </Button>
        ) : (
          <>
            <Button
              variant="ghost"
              disabled={ping.isPending}
              onClick={onClose}
              className="max-sm:h-11"
            >
              {t('hostFx.cancel')}
            </Button>
            <Button
              disabled={!plan.data || ping.isPending}
              onClick={() =>
                ping.mutate({ slotId: slot.slotId, action: 'run' })
              }
              data-testid="hostfx-measure-run"
              className="max-sm:h-11"
            >
              {ping.isPending
                ? t('hostFx.measure.running')
                : t('hostFx.measure.run')}
            </Button>
          </>
        )
      }
    >
      {error && (
        <p role="alert" className="mb-4 text-sm text-fg">
          {hostFxErrorText(error, t)}
        </p>
      )}
      {result ? (
        <div className="space-y-1" data-testid="hostfx-measure-result">
          <p className="text-lg font-semibold tabular-nums text-fg">
            {formatMs(result.totalMs)}
          </p>
          <p className="text-sm text-fg-label">
            {t('hostFx.measure.result', {
              roundTrip: formatMs(result.ms),
              rate: result.sampleRate / 1000,
              buffer: result.bufferFrames,
            })}
          </p>
          {result.chainLatency > 0 && (
            <p className="text-sm text-fg-label">
              {t('hostFx.measure.chain', {
                ms: formatMs((result.chainLatency * 1000) / result.sampleRate),
              })}
            </p>
          )}
          {result.confidence < 0.8 && (
            <p className="text-sm text-fg-label">{t('hostFx.measure.faint')}</p>
          )}
          <p className="text-xs text-fg-hint">{t('hostFx.measure.restored')}</p>
        </div>
      ) : (
        plan.data && (
          <div className="space-y-3">
            <p className="text-sm text-fg-label">
              {t('hostFx.measure.explain')}
            </p>
            <RoutingChanges
              changes={plan.data.changes}
              notes={plan.data.notes}
              warnings={[]}
              conflicts={[]}
            />
          </div>
        )
      )}
    </HostFxDialog>
  )
}
