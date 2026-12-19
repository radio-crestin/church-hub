import { CircleAlert, Undo2 } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { Label } from '~/ui/label'
import { useHasPermission } from '~/ui/PermissionGate'
import { NativeSelect } from '~/ui/select'
import { AlignmentList } from './AlignmentList'
import { BandCard } from './BandCard'
import { ChartLegend } from './ChartLegend'
import { CorrectionsStatus } from './CorrectionsStatus'
import { ModeList } from './ModeList'
import { ResponseChart } from './ResponseChart'
import { Rt60Bars } from './Rt60Bars'
import { SpeakerExtras } from './SpeakerExtras'
import { MixingNotice } from '../../../components/MixingNotice'
import { saidText } from '../../../utils/saidText'
import { speakerCurves } from '../../acoustics/speakerCurves'
import type { MeasurementResults } from '../../acoustics/types'
import { useCorrections } from '../../hooks/useCorrections'
import { useEditedBands } from '../../hooks/useEditedBands'
import type { Room } from '../../types'

interface AcousticsResultsProps {
  room: Room
  results: MeasurementResults
}

/** An analysed measurement: one speaker's chart and EQ bands, Apply and Undo, and the room's side panels. */
export function AcousticsResults({ room, results }: AcousticsResultsProps) {
  const { t, i18n } = useTranslation('mixing')
  const speakerSelectId = useId()
  const canControl = useHasPermission('mixing.control')
  const [speakerId, setSpeakerId] = useState<string | null>(null)
  const [selectedBand, setSelectedBand] = useState<number | null>(null)
  const edits = useEditedBands(results.measurementId)
  const corrections = useCorrections(room.id, results.measurementId)

  const nameOf = (id: string) =>
    room.speakers.find((s) => s.id === id)?.name ??
    results.speakers.find((s) => s.speakerId === id)?.name ??
    id
  const speaker =
    results.speakers.find((s) => s.speakerId === speakerId) ??
    results.speakers[0]
  const curves = useMemo(() => speaker && speakerCurves(speaker), [speaker])
  if (!speaker || !curves) return null
  const bands = edits.bandsOf(speaker)
  const setBand = canControl
    ? (i: number, band: (typeof bands)[number]) =>
        edits.setBand(speaker, i, band)
    : undefined
  const alignment = results.alignment
  const reference = alignment?.referenceSpeakerId
  // Speakers already in time with the reference need nothing said.
  const delays = Object.entries(alignment?.delaysMs ?? {}).filter(
    ([id, ms]) => id !== reference && Math.abs(ms) >= 0.05,
  )

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_15rem]">
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex min-w-48 flex-1 flex-col gap-1.5 sm:max-w-xs">
            <Label htmlFor={speakerSelectId}>
              {t('rooms.acoustics.speaker')}
            </Label>
            <NativeSelect
              id={speakerSelectId}
              value={speaker.speakerId}
              options={results.speakers.map((s) => ({
                value: s.speakerId,
                label: nameOf(s.speakerId),
              }))}
              onChange={(id) => {
                setSpeakerId(id)
                setSelectedBand(null)
              }}
              testId="room-acoustics-speaker"
            />
          </div>
          {canControl && (
            <div className="flex flex-wrap gap-2">
              {results.correctionsAppliedAt && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="max-md:h-11"
                  onClick={corrections.undo}
                  disabled={corrections.pending}
                  data-testid="room-acoustics-undo"
                >
                  <Undo2 className="h-4 w-4" />
                  {t('rooms.acoustics.undo')}
                </Button>
              )}
              {edits.edited(speaker.speakerId) && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="max-md:h-11"
                  onClick={() => edits.reset(speaker.speakerId)}
                  disabled={corrections.pending}
                  data-testid="room-acoustics-reset"
                >
                  {t('rooms.acoustics.reset')}
                </Button>
              )}
              <Button
                size="sm"
                className="max-md:h-11"
                onClick={() =>
                  corrections.apply(speaker.speakerId, bands, () =>
                    edits.reset(speaker.speakerId),
                  )
                }
                disabled={corrections.pending}
                data-testid="room-acoustics-apply"
              >
                {t('rooms.acoustics.apply')}
              </Button>
            </div>
          )}
        </div>
        {corrections.error && (
          <MixingNotice icon={CircleAlert} testId="room-acoustics-apply-error">
            {corrections.error.message}
          </MixingNotice>
        )}
        <CorrectionsStatus
          appliedAt={results.correctionsAppliedAt}
          applied={corrections.applied}
          undone={corrections.undone}
        />
        <ChartLegend hasTarget={curves.target !== null} />
        {/* A phone scrolls it sideways rather than shrinking its labels. */}
        <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
          <ResponseChart
            measured={curves.measured}
            target={curves.target ?? undefined}
            bands={bands}
            modes={results.modes}
            selected={selectedBand}
            onSelect={setSelectedBand}
            onBandChange={setBand}
          />
        </div>
        <SpeakerExtras suggestions={speaker.suggestions} />
        {bands.length === 0 ? (
          <p className="text-sm text-fg-hint">{t('rooms.acoustics.noBands')}</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-[repeat(auto-fill,minmax(19rem,1fr))]">
            {bands.map((band, i) => (
              <BandCard
                key={i}
                index={i}
                band={band}
                selected={selectedBand === i}
                onSelect={() => setSelectedBand(i)}
                onChange={setBand && ((next) => setBand(i, next))}
              />
            ))}
          </div>
        )}
      </div>
      <aside className="flex flex-col gap-6">
        {results.rt60 && (
          <Rt60Bars
            bands={results.rt60.bands}
            targetSeconds={results.rt60.targetMidSeconds}
          />
        )}
        {results.modes.length > 0 && <ModeList modes={results.modes} />}
        {delays.length > 0 && reference && (
          <AlignmentList
            items={delays.map(([id, delayMs]) => ({
              speakerName: nameOf(id),
              referenceName: nameOf(reference),
              delayMs,
            }))}
            unreliableBecause={
              alignment?.reliable === false
                ? alignment.unreliableBecause.map((why, i) =>
                    saidText(why, alignment.unreliableTexts?.[i], t, i18n),
                  )
                : []
            }
          />
        )}
      </aside>
    </div>
  )
}
