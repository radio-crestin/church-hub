import { CircleAlert, ImagePlus } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { createLogger } from '~/utils/logger'
import { RoomPictureCard } from './RoomPictureCard'
import { MixingNotice } from '../../../components/MixingNotice'
import { useRoomAction } from '../../hooks/useRoomAction'
import { readFileBase64 } from '../../service/readFileBase64'
import type { Room } from '../../types'

const logger = createLogger('mixing:rooms')

/** The room's photos: what agents look at to describe it and place mics; added from this device. */
export function PicturesTab({
  room,
  canSetup,
}: {
  room: Room
  canSetup: boolean
}) {
  const { t } = useTranslation('mixing')
  const input = useRef<HTMLInputElement>(null)
  const attach = useRoomAction<object>('room_attach_picture')

  const addFiles = async (files: FileList | null) => {
    for (const file of Array.from(files ?? [])) {
      const dataBase64 = await readFileBase64(file)
      await attach.mutateAsync({
        roomId: room.id,
        dataBase64,
        fileName: file.name,
      })
    }
  }

  return (
    <div className="flex flex-col gap-3" data-testid="room-pictures">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 text-sm text-fg-hint">
          {t('rooms.pictures.hint')}
        </p>
        {canSetup && (
          <>
            <Button
              size="sm"
              className="max-md:h-11"
              onClick={() => input.current?.click()}
              disabled={attach.isPending}
              data-testid="room-pictures-add"
            >
              <ImagePlus aria-hidden strokeWidth={1.5} className="h-4 w-4" />
              {t(
                attach.isPending
                  ? 'rooms.pictures.adding'
                  : 'rooms.pictures.add',
              )}
            </Button>
            <input
              ref={input}
              type="file"
              accept="image/*"
              multiple
              hidden
              data-testid="room-pictures-file"
              onChange={(event) => {
                // A failed upload also shows below, as attach.error.
                addFiles(event.target.files).catch((error) =>
                  logger.warn(`room picture upload failed: ${error}`),
                )
                event.target.value = ''
              }}
            />
          </>
        )}
      </div>
      {attach.error && (
        <MixingNotice icon={CircleAlert} testId="room-pictures-error">
          {attach.error.message}
        </MixingNotice>
      )}
      {room.pictures.length === 0 ? (
        <p className="text-sm text-fg-hint" data-testid="room-pictures-empty">
          {t('rooms.pictures.empty')}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {room.pictures.map((picture) => (
            <li key={picture.id}>
              <RoomPictureCard
                roomId={room.id}
                picture={picture}
                canSetup={canSetup}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
