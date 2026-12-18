import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Checkbox } from '~/ui/checkbox'
import { Label } from '~/ui/label'
import { NativeSelect } from '~/ui/select'
import type { SweepRequest } from '../../measure/types'
import type { Room } from '../../types'
import { NumberField } from '../fields/NumberField'

export type SweepChoice = Pick<
  SweepRequest,
  'micPositionId' | 'speakerIds' | 'level' | 'stimulus'
>

interface SweepFieldsProps {
  room: Room
  value: SweepChoice
  onChange: (next: SweepChoice) => void
}

/** Where the mic stands, which speakers play, how loud, and the console channel the sweep enters on. */
export function SweepFields({ room, value, onChange }: SweepFieldsProps) {
  const { t } = useTranslation('mixing')
  const positionId = useId()
  const playable = room.speakers.filter((s) => s.output)
  const onConsole = playable.some(
    (s) =>
      value.speakerIds.includes(s.id) && s.output?.kind !== 'usb-interface',
  )
  const toggle = (id: string, on: boolean) =>
    onChange({
      ...value,
      speakerIds: on
        ? playable
            .map((s) => s.id)
            .filter((s) => s === id || value.speakerIds.includes(s))
        : value.speakerIds.filter((s) => s !== id),
    })
  const setStimulus = (stimulus: SweepChoice['stimulus']) =>
    onChange({ ...value, stimulus: { ...value.stimulus, ...stimulus } })

  return (
    <div className="flex flex-col gap-3">
      <div className="flex max-w-sm flex-col gap-1.5">
        <Label htmlFor={positionId}>
          {t('rooms.measure.speakers.position')}
        </Label>
        <NativeSelect
          id={positionId}
          value={value.micPositionId}
          options={room.micPositions.map((p) => ({
            value: p.id,
            label: p.name,
          }))}
          onChange={(micPositionId) => onChange({ ...value, micPositionId })}
          testId="room-sweep-position"
        />
      </div>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium text-fg">
          {t('rooms.measure.speakers.which')}
        </legend>
        {playable.map((speaker) => (
          <Checkbox
            key={speaker.id}
            checked={value.speakerIds.includes(speaker.id)}
            onCheckedChange={(on) => toggle(speaker.id, on)}
            label={speaker.name}
            className="max-md:min-h-11"
          />
        ))}
      </fieldset>
      {onConsole && (
        <div className="grid max-w-md gap-3 sm:grid-cols-2">
          <NumberField
            label={t('rooms.measure.speakers.channel')}
            value={value.stimulus.channel}
            onCommit={(channel) => setStimulus({ channel })}
            disabled={false}
            suffix=""
            decimals={0}
            min={1}
            max={32}
            testId="room-sweep-channel"
          />
          <NumberField
            label={t('rooms.measure.speakers.playback')}
            value={value.stimulus.playbackChannel}
            onCommit={(playbackChannel) => setStimulus({ playbackChannel })}
            disabled={false}
            suffix=""
            decimals={0}
            min={1}
            max={64}
            testId="room-sweep-playback"
          />
          <p className="text-sm text-fg-hint sm:col-span-2">
            {t('rooms.measure.speakers.channelHint')}
          </p>
        </div>
      )}
      <Checkbox
        checked={value.level === 'quiet'}
        onCheckedChange={(on) =>
          onChange({ ...value, level: on ? 'quiet' : 'normal' })
        }
        label={t('rooms.measure.speakers.quiet')}
        className="max-md:min-h-11"
      />
    </div>
  )
}
