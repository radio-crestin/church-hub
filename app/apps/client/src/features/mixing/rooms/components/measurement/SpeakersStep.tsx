import { CircleAlert, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { Checkbox } from '~/ui/checkbox'
import { MeasurementStateNotices } from './MeasurementStateNotices'
import { StepCard } from './StepCard'
import { type SweepChoice, SweepFields } from './SweepFields'
import { SweepOutcomes } from './SweepOutcomes'
import { MixingNotice } from '../../../components/MixingNotice'
import type { CaptureSetup } from '../../capture/types'
import { useMeasurementState } from '../../hooks/useMeasurementState'
import { useRoomAction } from '../../hooks/useRoomAction'
import { sweepsOnConsole } from '../../measure/sweepsOnConsole'
import type { SweepRequest, SweepRun } from '../../measure/types'
import type { Room } from '../../types'

interface SpeakersStepProps {
  room: Room
  setup: CaptureSetup | undefined
  canControl: boolean
  onOpenResults: (measurementId: string) => void
}

/** Each speaker's sweep takes 5 s, a quiet one 20 s, plus its probe: a church's speakers in well under ten minutes. */
const SWEEPS_MS = 10 * 60_000
/** Deconvolving every recording of a measurement. */
const ANALYSIS_MS = 2 * 60_000

function firstChoice(room: Room): SweepChoice {
  const position =
    room.micPositions.find((p) => p.primary) ?? room.micPositions[0]
  return {
    micPositionId: position?.id ?? '',
    speakerIds: room.speakers.filter((s) => s.output).map((s) => s.id),
    level: 'normal',
    stimulus: {},
  }
}

/**
 * Step 3: the speakers swept one at a time at a mic position (the console
 * routed for each and put back after), more positions added to the same
 * measurement, then analysed and opened in Acoustics.
 */
export function SpeakersStep({
  room,
  setup,
  canControl,
  onOpenResults,
}: SpeakersStepProps) {
  const { t } = useTranslation('mixing')
  const [choice, setChoice] = useState(() => firstChoice(room))
  const [agreed, setAgreed] = useState(false)
  const measure = useRoomAction<SweepRequest, SweepRun>('measure_speakers', {
    timeoutMs: SWEEPS_MS,
    leavesMix: true,
  })
  const analyze = useRoomAction<{ roomId: string; measurementId: string }>(
    'measure_analyze',
    { timeoutMs: ANALYSIS_MS, leavesMix: true },
  )
  const run = measure.data
  const state = useMeasurementState(setup?.id)
  // This page's own sweeps say so on their button.
  const elsewhere = state && !measure.isPending ? state : undefined
  const missing = !setup
    ? 'noSetup'
    : room.micPositions.length === 0
      ? 'noPositions'
      : !room.speakers.some((s) => s.output)
        ? 'noSpeakers'
        : null
  // A console-fed speaker's sweep needs the channel it enters on.
  const ready =
    choice.speakerIds.length > 0 &&
    (choice.stimulus.channel !== undefined ||
      !sweepsOnConsole(room, choice.speakerIds))
  const error = measure.error ?? analyze.error
  const busy = measure.isPending || analyze.isPending

  return (
    <StepCard
      number={3}
      title={t('rooms.measure.speakers.title')}
      hint={t('rooms.measure.speakers.hint')}
      testId="room-measure-speakers"
    >
      {elsewhere && <MeasurementStateNotices state={elsewhere} />}
      {missing ? (
        <p className="text-sm text-fg-hint">
          {t(`rooms.measure.speakers.${missing}`)}
        </p>
      ) : (
        canControl &&
        setup && (
          <>
            <SweepFields room={room} value={choice} onChange={setChoice} />
            <MixingNotice icon={TriangleAlert} testId="room-sweep-warning">
              {t('rooms.measure.speakers.warning')}
            </MixingNotice>
            <Checkbox
              checked={agreed}
              onCheckedChange={setAgreed}
              label={t('rooms.measure.speakers.agree')}
              className="max-md:min-h-11"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant={run ? 'secondary' : 'primary'}
                className="max-md:h-11"
                disabled={!agreed || !ready || busy || !!state?.running}
                onClick={() =>
                  measure.mutate({
                    ...choice,
                    roomId: room.id,
                    setupId: setup.id,
                    measurementId: run?.measurementId,
                    muteOtherSources: true,
                    userAgreed: true,
                  })
                }
                data-testid="room-sweep-measure"
              >
                {measure.isPending
                  ? t('rooms.measure.speakers.measuring')
                  : t('rooms.measure.speakers.measure', {
                      count: choice.speakerIds.length,
                    })}
              </Button>
              {run && (
                <Button
                  size="sm"
                  className="max-md:h-11"
                  disabled={busy}
                  onClick={() =>
                    analyze.mutate(
                      { roomId: room.id, measurementId: run.measurementId },
                      { onSuccess: () => onOpenResults(run.measurementId) },
                    )
                  }
                  data-testid="room-sweep-analyze"
                >
                  {analyze.isPending
                    ? t('rooms.measure.speakers.analysing')
                    : t('rooms.measure.speakers.analyse')}
                </Button>
              )}
              {run && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="max-md:h-11"
                  disabled={busy}
                  onClick={() => measure.reset()}
                  data-testid="room-sweep-new"
                >
                  {t('rooms.measure.speakers.startNew')}
                </Button>
              )}
            </div>
          </>
        )
      )}
      {error && (
        <MixingNotice icon={CircleAlert} testId="room-sweep-error">
          {error.message}
        </MixingNotice>
      )}
      {run && (
        <>
          <SweepOutcomes outcomes={run.results} speakers={room.speakers} />
          <p
            className="text-sm text-fg-hint"
            data-testid="room-sweep-positions"
          >
            {t('rooms.measure.speakers.positions', {
              count: run.positionsSoFar.length,
            })}
          </p>
        </>
      )}
    </StepCard>
  )
}
