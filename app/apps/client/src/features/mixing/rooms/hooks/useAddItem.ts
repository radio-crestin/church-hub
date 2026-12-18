import { useTranslation } from 'react-i18next'

import { useRoomAction } from './useRoomAction'
import type { Room, RoomItem } from '../types'
import { nextName } from '../utils/nextName'

/**
 * Adding a speaker or a mic position: named "Speaker 3" / "Mic position 2",
 * placed where it is likely (a speaker at the front, 1.8 m up; a mic in the
 * middle of the seats at seated ear height), then selected to be moved.
 */
export function useAddItem(room: Room, onAdded: (item: RoomItem) => void) {
  const { t } = useTranslation('mixing')
  const setSpeaker = useRoomAction<object, { id: string }>('room_set_speaker')
  const setMic = useRoomAction<object, { id: string }>('room_set_mic_position')
  const width = room.dimensions?.width ?? 6
  const length = room.dimensions?.length ?? 10

  const addSpeaker = () =>
    setSpeaker.mutate(
      {
        roomId: room.id,
        name: nextName(
          (n) => t('rooms.speaker.newName', { n }),
          room.speakers.map((s) => s.name),
        ),
        role: 'other',
        position: { x: width / 2, y: Math.min(1, length / 4), z: 1.8 },
        aimDeg: 0,
      },
      { onSuccess: ({ id }) => onAdded({ kind: 'speaker', id }) },
    )

  const addMic = () =>
    setMic.mutate(
      {
        roomId: room.id,
        name: nextName(
          (n) => t('rooms.mic.newName', { n }),
          room.micPositions.map((m) => m.name),
        ),
        position: { x: width / 2, y: length * 0.6, z: 1.2 },
        primary: room.micPositions.length === 0 || undefined,
      },
      { onSuccess: ({ id }) => onAdded({ kind: 'mic', id }) },
    )

  return {
    addSpeaker,
    addMic,
    pending: setSpeaker.isPending || setMic.isPending,
    error: (setSpeaker.error ?? setMic.error)?.message,
  }
}
