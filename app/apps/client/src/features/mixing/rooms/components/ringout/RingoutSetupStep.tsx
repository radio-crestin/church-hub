import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { ConfirmModal } from '~/ui/modal'
import { RingoutFields } from './RingoutFields'
import { ToolError } from '../../../recordings/components/ToolError'
import { useStage } from '../../../stage/hooks/useStage'
import type { MixState } from '../../../types'
import { useRingOutAction } from '../../hooks/useRingOutAction'
import { intoOptions } from '../../ringout/intoOptions'
import { micOptions } from '../../ringout/micOptions'
import { routeLabel } from '../../ringout/routeLabel'
import type { RingOutChoice, RingOutStarted } from '../../ringout/types'
import type { Room } from '../../types'
import { StepCard } from '../measurement/StepCard'

interface RingoutSetupStepProps {
  room: Room
  mix: MixState | undefined
  isConnected: boolean
  canControl: boolean
  running: boolean
  onStarted: (run: RingOutStarted, maxDb: number) => void
}

const DEFAULTS: Omit<RingOutChoice, 'micChannel' | 'into'> = {
  raise: 'send',
  maxDb: 3,
  stopAtFirstRing: false,
  finish: 'safe',
  maxNotches: 4,
  maxLevelDbfs: -6,
}

/** Step 1: the mic, the mix it is rung out into, what is raised and how far; started behind a warning. */
export function RingoutSetupStep({
  room,
  mix,
  isConnected,
  canControl,
  running,
  onStarted,
}: RingoutSetupStepProps) {
  const { t } = useTranslation('mixing')
  const stage = useStage(room.id).data
  const mics = micOptions(stage, mix, t)
  const intos = intoOptions(mix, t)
  const [picked, setPicked] = useState<Partial<RingOutChoice>>({})
  const [asking, setAsking] = useState(false)
  const run = useRingOutAction<object, RingOutStarted>('ringout_run')
  const firstInto = intos[0]?.value
  const choice: RingOutChoice = {
    ...DEFAULTS,
    micChannel: Number(mics[0]?.value ?? 0),
    into: firstInto === 'main' || !firstInto ? 'main' : Number(firstInto),
    ...picked,
  }
  const why = !isConnected
    ? t('rooms.ringout.setup.connectFirst')
    : !canControl
      ? t('rooms.ringout.setup.noControl')
      : mics.length === 0
        ? t('rooms.ringout.setup.noChannels')
        : null
  const route = routeLabel(
    {
      micChannel: choice.micChannel,
      into:
        choice.into === 'main'
          ? { kind: 'main' }
          : { kind: 'bus', number: choice.into },
    },
    mix,
    t,
  )

  return (
    <StepCard
      number={1}
      title={t('rooms.ringout.setup.title')}
      hint={t('rooms.ringout.setup.hint')}
      testId="room-ringout-setup"
    >
      <RingoutFields
        mics={mics}
        intos={intos}
        value={choice}
        onChange={(next) => setPicked({ ...picked, ...next })}
        disabled={why !== null || running}
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button
          size="sm"
          className="max-md:h-11"
          disabled={why !== null || running || run.isPending}
          onClick={() => setAsking(true)}
          data-testid="room-ringout-start"
        >
          {running || run.isPending
            ? t('rooms.ringout.setup.running')
            : t('rooms.ringout.setup.start')}
        </Button>
        {why && (
          <p className="text-sm text-fg-hint" data-testid="room-ringout-why">
            {why}
          </p>
        )}
      </div>
      <ToolError error={run.error} />
      <ConfirmModal
        isOpen={asking}
        title={t('rooms.ringout.confirm.title', { route })}
        message={t('rooms.ringout.confirm.message')}
        confirmLabel={t('rooms.ringout.confirm.go')}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false)
          run.mutate(
            { ...choice, roomId: room.id, userAgreed: true, wait: false },
            { onSuccess: (started) => onStarted(started, choice.maxDb) },
          )
        }}
        testId="room-ringout-confirm"
      >
        <ul className="list-disc space-y-1 pl-5 text-sm text-fg-label">
          <li>{t('rooms.ringout.confirm.empty')}</li>
          <li>{t('rooms.ringout.confirm.protection')}</li>
          <li>{t('rooms.ringout.confirm.stop')}</li>
        </ul>
      </ConfirmModal>
    </StepCard>
  )
}
