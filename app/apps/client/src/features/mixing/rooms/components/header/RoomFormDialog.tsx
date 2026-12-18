import { CircleAlert } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '~/ui/input'
import { Label } from '~/ui/label'
import { ConfirmModal } from '~/ui/modal'
import { MixingNotice } from '../../../components/MixingNotice'
import { useRoomAction } from '../../hooks/useRoomAction'
import type { Room } from '../../types'
import { parseMetres } from '../../utils/parseMetres'

interface RoomFormDialogProps {
  /** The room to edit; none adds a new one. */
  room?: Room
  onClose: () => void
  onSaved: (room: Room) => void
}

const SIDES = ['length', 'width', 'height'] as const
type Side = (typeof SIDES)[number]

const textOf = (n: number | undefined) => (n === undefined ? '' : String(n))

/** Mount it to open it. A new room, or a room's name, size and materials (the size comes from its 3D model once it has one). */
export function RoomFormDialog({
  room,
  onClose,
  onSaved,
}: RoomFormDialogProps) {
  const { t } = useTranslation('mixing')
  const id = useId()
  const create = useRoomAction<object, Room>('room_create')
  const update = useRoomAction<object, Room>('room_update')
  const action = room ? update : create
  // Mounted only while open, so each opening starts from the saved room.
  const [name, setName] = useState(room?.name ?? '')
  const [size, setSize] = useState<Record<Side, string>>({
    length: textOf(room?.dimensions?.length),
    width: textOf(room?.dimensions?.width),
    height: textOf(room?.dimensions?.height),
  })
  const [materials, setMaterials] = useState(room?.materials ?? '')
  const sizeFromModel = room?.geometry !== undefined

  const sides = SIDES.map((side) => parseMetres(size[side]))
  const sizeGiven = sides.every((n) => n !== null && n > 0)
  const sizeEmpty = SIDES.every((side) => size[side].trim() === '')
  const valid = name.trim() !== '' && (sizeGiven || sizeEmpty || sizeFromModel)

  const submit = () => {
    if (!valid) return
    const dimensions =
      sizeGiven && !sizeFromModel
        ? { length: sides[0], width: sides[1], height: sides[2] }
        : undefined
    action.mutate(
      {
        ...(room ? { roomId: room.id } : {}),
        name: name.trim(),
        dimensions,
        materials: materials.trim() || undefined,
      },
      { onSuccess: onSaved },
    )
  }

  return (
    <ConfirmModal
      isOpen
      title={t(room ? 'rooms.form.editTitle' : 'rooms.form.createTitle')}
      message={t('rooms.form.message')}
      confirmLabel={t(room ? 'rooms.form.save' : 'rooms.form.create')}
      onConfirm={submit}
      onCancel={onClose}
      isLoading={action.isPending || !valid}
      testId="room-form"
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-name`}>{t('rooms.form.name')}</Label>
          <Input
            id={`${id}-name`}
            value={name}
            placeholder={t('rooms.form.namePlaceholder')}
            onChange={(event) => setName(event.target.value)}
            data-testid="room-form-name"
            className="max-md:h-11"
          />
        </div>
        <fieldset className="flex flex-col gap-1.5" disabled={sizeFromModel}>
          <legend className="mb-1.5 text-sm font-medium text-fg-label">
            {t('rooms.form.size')}
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {SIDES.map((side) => (
              <div key={side} className="flex flex-col gap-1">
                <label
                  htmlFor={`${id}-${side}`}
                  className="text-xs text-fg-hint"
                >
                  {t(`rooms.form.${side}`)}
                </label>
                <Input
                  id={`${id}-${side}`}
                  inputMode="decimal"
                  value={size[side]}
                  onChange={(event) =>
                    setSize({ ...size, [side]: event.target.value })
                  }
                  data-testid={`room-form-${side}`}
                  className="tabular-nums max-md:h-11"
                />
              </div>
            ))}
          </div>
          <p className="text-xs text-fg-hint">
            {t(
              sizeFromModel
                ? 'rooms.form.sizeFromModel'
                : 'rooms.form.sizeHint',
            )}
          </p>
        </fieldset>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-materials`}>{t('rooms.form.materials')}</Label>
          <Input
            id={`${id}-materials`}
            value={materials}
            placeholder={t('rooms.form.materialsPlaceholder')}
            onChange={(event) => setMaterials(event.target.value)}
            data-testid="room-form-materials"
            className="max-md:h-11"
          />
        </div>
        {action.error && (
          <MixingNotice icon={CircleAlert} testId="room-form-error">
            {action.error.message}
          </MixingNotice>
        )}
        <button type="submit" hidden />
      </form>
    </ConfirmModal>
  )
}
