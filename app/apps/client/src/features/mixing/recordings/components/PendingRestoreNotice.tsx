import { RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ToolError } from './ToolError'
import { MixingNotice } from '../../components/MixingNotice'
import { planText } from '../../utils/planText'
import { useRecordingAction } from '../hooks/useRecordingAction'
import type { RoutingRestore } from '../types'

interface PendingRestoreNoticeProps {
  restores: RoutingRestore[]
  /** The console is connected and this user may change it. */
  canRestore: boolean
}

/**
 * Routing Church Hub switched for a recording or a playback and hasn't put
 * back (after a crash, or a restore that failed): put it back, or leave it.
 */
export function PendingRestoreNotice({
  restores,
  canRestore,
}: PendingRestoreNoticeProps) {
  const { t } = useTranslation('mixing')
  const restore = useRecordingAction<{ discard?: boolean }>(
    'usb_routing_restore',
  )
  const first = restores[0]
  if (!first) return null
  const labels = restores.map((r) => planText(r.holder, t)).join(', ')
  return (
    <div className="flex flex-col gap-1">
      <MixingNotice
        icon={RotateCcw}
        testId="mixing-recordings-restore"
        action={
          canRestore && (
            <div className="flex shrink-0 gap-1">
              <Button
                size="sm"
                variant="ghost"
                disabled={restore.isPending}
                onClick={() => restore.mutate({ discard: true })}
                className="max-md:h-11"
              >
                {t('recordings.restore.leave')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                data-testid="mixing-recordings-restore-put-back"
                disabled={restore.isPending}
                onClick={() => restore.mutate({})}
                className="max-md:h-11"
              >
                {t('recordings.restore.putBack')}
              </Button>
            </div>
          )
        }
      >
        {first.fromEarlierRun
          ? t('recordings.restore.earlierRun', { labels })
          : t('recordings.restore.failed', { labels })}
      </MixingNotice>
      <ToolError error={restore.error} />
    </div>
  )
}
