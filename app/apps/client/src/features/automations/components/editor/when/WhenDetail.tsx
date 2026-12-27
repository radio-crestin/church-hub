import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { CONTENT_TYPES } from '~/features/livestream/constants/content-types'
import { DaysAndTime } from '~/features/schedules/components/DaysAndTime'
import { ScenePicker } from './ScenePicker'
import { SongsPicker } from './SongsPicker'
import type { Draft } from '../../../draft/types'
import { Tile } from '../Tile'

const EVENTS = [
  'stream_started',
  'stream_stopped',
  'recording_started',
  'recording_stopped',
] as const

interface WhenDetailProps {
  draft: Draft
  onChange: (part: Partial<Draft>) => void
}

/** Which scene, song, kind of content, event or time it is, once its kind is chosen. */
export function WhenDetail({ draft, onChange }: WhenDetailProps) {
  const { t } = useTranslation(['automations', 'livestream'])

  const ask = (question: string | null, answers: ReactNode) => (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      {question && <p className="text-sm text-fg-label">{question}</p>}
      {answers}
    </div>
  )

  switch (draft.when) {
    case 'scene': {
      const several = draft.act === 'mixer' || draft.act === null
      return ask(
        t(several ? 'editor.when.whichScenes' : 'editor.do.whichScene'),
        <ScenePicker
          several={several}
          chosen={draft.scenes}
          onChange={(scenes) => onChange({ scenes })}
        />,
      )
    }
    case 'song':
      return ask(
        t('editor.when.whichSongs'),
        <SongsPicker
          songs={draft.songs}
          onChange={(songs) => onChange({ songs })}
        />,
      )
    case 'content':
      return ask(
        t('editor.when.whichContent'),
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {CONTENT_TYPES.map(({ value, labelKey }) => (
            <Tile
              key={value}
              label={t(`livestream:${labelKey}`)}
              chosen={draft.content === value}
              onClick={() => onChange({ content: value })}
              testId={`automation-content-${value}`}
            />
          ))}
        </div>,
      )
    case 'stream':
      return ask(
        t('editor.when.whichEvent'),
        <div className="grid gap-2 sm:grid-cols-2">
          {EVENTS.map((event) => (
            <Tile
              key={event}
              label={t(`editor.when.events.${event}`)}
              chosen={draft.event === event}
              onClick={() => onChange({ event })}
              testId={`automation-event-${event}`}
            />
          ))}
        </div>,
      )
    case 'time':
      return ask(
        t('editor.when.days'),
        <div className="flex max-w-md flex-col gap-3">
          <DaysAndTime
            value={draft.startOn}
            onChange={(startOn) => onChange({ startOn })}
          />
        </div>,
      )
    default:
      return null
  }
}
