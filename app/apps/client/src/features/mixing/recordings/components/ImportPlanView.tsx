import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { Button } from '~/ui/button'
import { type ImportTrackChoice, ImportTrackRow } from './ImportTrackRow'
import { MissingMedia } from './MissingMedia'
import { planText } from '../../utils/planText'
import type { ImportPlan } from '../types'
import { formatDuration } from '../utils/formatDuration'

export interface ImportRequest {
  name?: string
  tracks: { key: string; channel: number | null; include: boolean }[]
}

interface ImportPlanViewProps {
  plan: ImportPlan
  busy: boolean
  onTake: (take: string) => void
  onAddFolder: (path: string) => void
  onBack: () => void
  onImport: (request: ImportRequest) => void
}

const choicesOf = (plan: ImportPlan): Record<string, ImportTrackChoice> =>
  Object.fromEntries(
    plan.tracks.map((t) => [t.key, { channel: t.channel, include: t.include }]),
  )

/**
 * A session read for import: what it is, the take, each track with the
 * channel proposed for it (a select) and whether it is included, the files
 * it can't find, then a name and Import.
 */
export function ImportPlanView({
  plan,
  busy,
  onTake,
  onAddFolder,
  onBack,
  onImport,
}: ImportPlanViewProps) {
  const { t } = useTranslation('mixing')
  const nameId = useId()
  const takeId = useId()
  const [name, setName] = useState(plan.name)
  const [choices, setChoices] = useState(() => choicesOf(plan))
  useEffectOnChange(() => {
    setChoices(choicesOf(plan))
    setName(plan.name)
  }, [plan])
  const channels = Array.from({ length: plan.channels }, (_, i) => ({
    value: i + 1,
    label: plan.channelNames[i + 1]
      ? `${i + 1} · ${plan.channelNames[i + 1]}`
      : t('recordings.player.channel', { number: i + 1 }),
  }))
  const included = Object.values(choices).filter((c) => c.include).length
  const notes = [...(plan.mappingNotes ?? []), ...plan.warnings].map((note) =>
    planText(note, t),
  )

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-fg-body tabular-nums">
        {t('recordings.import.summary', {
          format: t(`plan.format.${plan.format}`),
          length: formatDuration(plan.durationMs),
          count: plan.tracks.length,
          rate: plan.sampleRate / 1000,
        })}
      </p>
      {plan.takes && plan.takes.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={takeId} className="text-sm font-medium text-fg">
            {t('recordings.import.take')}
          </label>
          <select
            id={takeId}
            value={plan.take ?? ''}
            onChange={(e) => onTake(e.target.value)}
            className="h-9 rounded-[10px] bg-field px-3 text-sm text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus max-md:h-11 max-md:text-base"
          >
            {plan.takes.map((take) => (
              <option key={take.id} value={take.id}>
                {take.label} · {formatDuration(take.durationMs)}
              </option>
            ))}
          </select>
        </div>
      )}
      <ul
        data-testid="mixing-recordings-import-mapping"
        className="flex flex-col divide-y divide-line rounded-lg border border-line"
      >
        {plan.tracks.map((track) => (
          <ImportTrackRow
            key={track.key}
            track={track}
            choice={choices[track.key] ?? { channel: null, include: false }}
            channels={channels}
            onChange={(choice) =>
              setChoices({ ...choices, [track.key]: choice })
            }
          />
        ))}
      </ul>
      <MissingMedia missing={plan.missing} onAddFolder={onAddFolder} />
      {notes.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm text-fg-hint">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={nameId} className="text-sm font-medium text-fg">
          {t('recordings.recordPanel.name')}
        </label>
        <input
          id={nameId}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-9 rounded-[10px] bg-field px-3 text-sm text-fg focus:outline-none focus:ring-1 focus:ring-inset focus:ring-focus max-md:h-11 max-md:text-base"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          data-testid="mixing-recordings-import-start"
          disabled={busy || included === 0}
          onClick={() =>
            onImport({
              ...(name.trim() && { name: name.trim() }),
              tracks: Object.entries(choices).map(([key, choice]) => ({
                key,
                ...choice,
              })),
            })
          }
          className="max-md:h-11 max-md:flex-1"
        >
          {t('recordings.import.start', { count: included })}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={onBack}
          className="max-md:h-11 max-md:flex-1"
        >
          {t('recordings.import.back')}
        </Button>
      </div>
    </div>
  )
}
