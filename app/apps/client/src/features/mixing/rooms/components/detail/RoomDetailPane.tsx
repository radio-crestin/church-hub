import { CircleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { MicDetail } from './MicDetail'
import { SpeakerDetail } from './SpeakerDetail'
import { MixingNotice } from '../../../components/MixingNotice'
import type { ItemWrite } from '../../hooks/useItemWrite'
import type { Room, RoomItem } from '../../types'

interface RoomDetailPaneProps {
  room: Room
  selected: RoomItem | null
  onDeselect: () => void
  write: ItemWrite
  canSetup: boolean
}

/** Beside the plan: the selected speaker's or mic position's details, saved as they are typed. */
export function RoomDetailPane({
  room,
  selected,
  onDeselect,
  write,
  canSetup,
}: RoomDetailPaneProps) {
  const { t } = useTranslation('mixing')
  const speaker =
    selected?.kind === 'speaker'
      ? room.speakers.find((s) => s.id === selected.id)
      : undefined
  const mic =
    selected?.kind === 'mic'
      ? room.micPositions.find((m) => m.id === selected.id)
      : undefined
  const item = speaker || mic ? selected : null

  return (
    <section
      aria-label={t('rooms.detail.label')}
      data-testid="room-detail"
      className="flex flex-col gap-3 lg:w-72 lg:shrink-0 lg:overflow-y-auto lg:border-l lg:border-line lg:pl-4"
    >
      {item && (
        <h3 className="text-base font-semibold text-fg">
          {t(
            item.kind === 'speaker' ? 'rooms.speaker.title' : 'rooms.mic.title',
          )}
        </h3>
      )}
      {write.error && (
        <MixingNotice icon={CircleAlert} testId="room-detail-error">
          {write.error}
        </MixingNotice>
      )}
      {item && speaker && (
        <SpeakerDetail
          key={speaker.id}
          roomId={room.id}
          speaker={speaker}
          save={(fields) => write.save(item, fields)}
          remove={() => write.remove(item, onDeselect)}
          removing={write.pending}
          canSetup={canSetup}
        />
      )}
      {item && mic && (
        <MicDetail
          key={mic.id}
          mic={mic}
          save={(fields) => write.save(item, fields)}
          remove={() => write.remove(item, onDeselect)}
          removing={write.pending}
          canSetup={canSetup}
        />
      )}
      {!item && (
        <p className="text-sm text-fg-hint">{t('rooms.detail.empty')}</p>
      )}
    </section>
  )
}
