import { useTranslation } from 'react-i18next'

import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'
import { LiveRun } from './LiveRun'
import { RunOutcome } from './RunOutcome'
import { ToolError } from '../../../recordings/components/ToolError'
import type { MixState } from '../../../types'
import { useRingOutAction } from '../../hooks/useRingOutAction'
import type { RingOutProgress, RingOutView } from '../../ringout/types'
import { StepCard } from '../measurement/StepCard'

interface ListeningStepProps {
  running: (RingOutView & { progress: RingOutProgress }) | null
  /** The run followed here, once it has ended. */
  ended: RingOutView | undefined
  /** Where the run this page started began, and its limit. */
  started: { ringOutId: string; startDb: number; maxDb: number } | null
  mix: MixState | undefined
  canControl: boolean
}

/** Step 2: the ring-out followed as it runs (Stop or Escape puts the gain back), then how it ended. */
export function ListeningStep({
  running,
  ended,
  started,
  mix,
  canControl,
}: ListeningStepProps) {
  const { t } = useTranslation('mixing')
  const stop = useRingOutAction<object>('ringout_stop')
  const stopNow = () => {
    if (!stop.isPending) stop.mutate({})
  }
  useCloseOnEscape(running !== null && canControl, stopNow)

  return (
    <StepCard
      number={2}
      title={t('rooms.ringout.listening.title')}
      hint={t('rooms.ringout.listening.hint')}
      testId="room-ringout-listening"
    >
      {running ? (
        <LiveRun
          run={running}
          limits={
            started?.ringOutId === running.ringOutId ? started : undefined
          }
          mix={mix}
          canControl={canControl}
          stopping={stop.isPending}
          onStop={stopNow}
        />
      ) : ended ? (
        <RunOutcome
          key={ended.ringOutId}
          run={ended}
          mix={mix}
          canControl={canControl}
        />
      ) : (
        <p className="text-sm text-fg-hint">
          {t('rooms.ringout.listening.idle')}
        </p>
      )}
      <ToolError error={stop.error} />
    </StepCard>
  )
}
