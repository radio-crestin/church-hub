import { CircleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { MixingNotice } from '../../../components/MixingNotice'
import { useRoomAction } from '../../hooks/useRoomAction'
import { useRoomPictureUrl } from '../../hooks/useRoomPictureUrl'
import type { RoomPicture } from '../../types'
import { RemoveItemButton } from '../detail/RemoveItemButton'
import { CommitField } from '../fields/CommitField'

interface RoomPictureCardProps {
  roomId: string
  picture: RoomPicture
  canSetup: boolean
}

/** One photo with its caption (what it shows, for agents too). */
export function RoomPictureCard({
  roomId,
  picture,
  canSetup,
}: RoomPictureCardProps) {
  const { t } = useTranslation('mixing')
  const url = useRoomPictureUrl(roomId, picture.id, 800)
  const caption = useRoomAction<object>('room_update_picture')
  const remove = useRoomAction<object>('room_remove_picture')
  const testId = `room-picture-${picture.id}`
  const error = (caption.error ?? remove.error)?.message

  return (
    <figure className="flex flex-col gap-2" data-testid={testId}>
      <div className="aspect-[4/3] overflow-hidden rounded-lg border border-line bg-field">
        {url && (
          <img
            src={url}
            alt={picture.caption ?? picture.file}
            className="h-full w-full object-cover"
          />
        )}
      </div>
      <figcaption className="flex flex-col gap-2">
        <CommitField
          label={t('rooms.pictures.caption')}
          value={picture.caption ?? ''}
          onCommit={(text) =>
            caption.mutate({ roomId, pictureId: picture.id, caption: text })
          }
          disabled={!canSetup}
          testId={`${testId}-caption`}
        />
        {error && (
          <MixingNotice icon={CircleAlert} testId={`${testId}-error`}>
            {error}
          </MixingNotice>
        )}
        {canSetup && (
          <RemoveItemButton
            label={t('rooms.pictures.remove')}
            question={t('rooms.pictures.removeQuestion')}
            onConfirm={() => remove.mutate({ roomId, pictureId: picture.id })}
            pending={remove.isPending}
            testId={`${testId}-remove`}
          />
        )}
      </figcaption>
    </figure>
  )
}
