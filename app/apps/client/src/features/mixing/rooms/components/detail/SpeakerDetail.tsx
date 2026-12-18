import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Label } from '~/ui/label'
import { NativeSelect } from '~/ui/select'
import { PositionFields } from './PositionFields'
import { RemoveItemButton } from './RemoveItemButton'
import { SPEAKER_ROLES } from '../../constants'
import type { Speaker, SpeakerRole } from '../../types'
import { outputLabel } from '../../utils/outputLabel'
import { CommitField } from '../fields/CommitField'
import { NumberField } from '../fields/NumberField'

interface SpeakerDetailProps {
  speaker: Speaker
  save: (
    fields: Partial<Omit<Speaker, 'group'>> & { group?: string | null },
  ) => void
  remove: () => void
  removing: boolean
  canSetup: boolean
}

/** One speaker: its name, role, model, place, aim, group and the mix that feeds it. */
export function SpeakerDetail({
  speaker,
  save,
  remove,
  removing,
  canSetup,
}: SpeakerDetailProps) {
  const { t } = useTranslation('mixing')
  const roleId = useId()
  const locked = !canSetup
  const testId = `room-speaker-${speaker.id}`

  return (
    <div className="flex flex-col gap-4" data-testid={testId}>
      <CommitField
        label={t('rooms.speaker.name')}
        value={speaker.name}
        parse={(text) => text.trim() || null}
        onCommit={(name) => save({ name })}
        disabled={locked}
        testId={`${testId}-name`}
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={roleId}>{t('rooms.speaker.role')}</Label>
        <NativeSelect
          id={roleId}
          value={speaker.role}
          options={SPEAKER_ROLES.map((role) => ({
            value: role,
            label: t(`rooms.roles.${role}`),
          }))}
          onChange={(role: SpeakerRole) => save({ role })}
          disabled={locked}
          testId={`${testId}-role`}
        />
      </div>
      <CommitField
        label={t('rooms.speaker.model')}
        value={speaker.model ?? ''}
        onCommit={(model) => save({ model })}
        disabled={locked}
        testId={`${testId}-model`}
      />
      <PositionFields
        position={speaker.position}
        onCommit={(position) => save({ position })}
        disabled={locked}
        testId={`${testId}-position`}
      />
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label={t('rooms.speaker.aim')}
          value={speaker.aimDeg}
          onCommit={(aimDeg) => save({ aimDeg })}
          disabled={locked}
          suffix="°"
          decimals={0}
          min={-180}
          max={180}
          testId={`${testId}-aim`}
        />
        <NumberField
          label={t('rooms.speaker.tilt')}
          value={speaker.tiltDeg}
          onCommit={(tiltDeg) => save({ tiltDeg })}
          disabled={locked}
          suffix="°"
          decimals={0}
          min={-90}
          max={90}
          testId={`${testId}-tilt`}
        />
      </div>
      <CommitField
        label={t('rooms.speaker.group')}
        value={speaker.group ?? ''}
        onCommit={(group) => save({ group: group || null })}
        disabled={locked}
        testId={`${testId}-group`}
      />
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-fg-label">
          {t('rooms.speaker.fedBy')}
        </p>
        <p className="text-sm text-fg" data-testid={`${testId}-output`}>
          {speaker.output
            ? outputLabel(t, speaker.output)
            : t('rooms.speaker.noOutput')}
        </p>
      </div>
      {canSetup && (
        <RemoveItemButton
          label={t('rooms.speaker.remove')}
          question={t('rooms.speaker.removeQuestion', { name: speaker.name })}
          onConfirm={remove}
          pending={removing}
          testId={`${testId}-remove`}
        />
      )}
    </div>
  )
}
