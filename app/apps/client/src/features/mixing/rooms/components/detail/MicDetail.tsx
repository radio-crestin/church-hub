import { useTranslation } from 'react-i18next'

import { SwitchRow } from '~/ui/switch/SwitchRow'
import { PositionFields } from './PositionFields'
import { RemoveItemButton } from './RemoveItemButton'
import type { MicPosition } from '../../types'
import { CommitField } from '../fields/CommitField'

interface MicDetailProps {
  mic: MicPosition
  save: (fields: Partial<MicPosition>) => void
  remove: () => void
  removing: boolean
  canSetup: boolean
}

/** One measurement-mic position: its name, place and whether it is the main listening spot. */
export function MicDetail({
  mic,
  save,
  remove,
  removing,
  canSetup,
}: MicDetailProps) {
  const { t } = useTranslation('mixing')
  const locked = !canSetup
  const testId = `room-mic-${mic.id}`

  return (
    <div className="flex flex-col gap-4" data-testid={testId}>
      <CommitField
        label={t('rooms.mic.name')}
        value={mic.name}
        parse={(text) => text.trim() || null}
        onCommit={(name) => save({ name })}
        disabled={locked}
        testId={`${testId}-name`}
      />
      <PositionFields
        position={mic.position}
        onCommit={(position) => save({ position })}
        disabled={locked}
        testId={`${testId}-position`}
      />
      <SwitchRow
        label={t('rooms.mic.primary')}
        description={t('rooms.mic.primaryHint')}
        checked={mic.primary === true}
        onCheckedChange={(primary) => save({ primary })}
        disabled={locked}
        testId={`${testId}-primary`}
      />
      <CommitField
        label={t('rooms.mic.notes')}
        value={mic.notes ?? ''}
        onCommit={(notes) => save({ notes })}
        disabled={locked}
        testId={`${testId}-notes`}
      />
      {canSetup && (
        <RemoveItemButton
          label={t('rooms.mic.remove')}
          question={t('rooms.mic.removeQuestion', { name: mic.name })}
          onConfirm={remove}
          pending={removing}
          testId={`${testId}-remove`}
        />
      )}
    </div>
  )
}
