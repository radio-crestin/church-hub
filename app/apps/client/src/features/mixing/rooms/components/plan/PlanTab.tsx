import { useTranslation } from 'react-i18next'

import { NoFloor } from './NoFloor'
import { RoomPlan } from './RoomPlan'
import { useItemWrite } from '../../hooks/useItemWrite'
import type { Point2, Room, RoomItem } from '../../types'
import { floorOutline } from '../../utils/floorOutline'
import { RoomDetailPane } from '../detail/RoomDetailPane'

interface PlanTabProps {
  room: Room
  selected: RoomItem | null
  onSelect: (item: RoomItem | null) => void
  onEditRoom: () => void
  canSetup: boolean
}

/** The floor plan with the speakers and mic positions, and the selected one's details beside it. */
export function PlanTab({
  room,
  selected,
  onSelect,
  onEditRoom,
  canSetup,
}: PlanTabProps) {
  const { t } = useTranslation('mixing')
  const write = useItemWrite(room.id)
  const floor = floorOutline(room)

  const move = (item: RoomItem, to: Point2) => {
    const now =
      item.kind === 'speaker'
        ? room.speakers.find((s) => s.id === item.id)?.position
        : room.micPositions.find((m) => m.id === item.id)?.position
    write.save(item, { position: { z: now?.z ?? 0, ...now, ...to } })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
        <div className="relative aspect-[4/3] w-full rounded-lg border border-line bg-app lg:aspect-auto lg:min-h-[22rem] lg:flex-1">
          {floor ? (
            <RoomPlan
              room={room}
              floor={floor}
              selected={selected}
              onSelect={onSelect}
              onMove={move}
              movable={canSetup}
            />
          ) : (
            <NoFloor onEditRoom={onEditRoom} canSetup={canSetup} />
          )}
        </div>
        {floor && canSetup && (
          <p className="text-xs text-fg-hint">{t('rooms.plan.hint')}</p>
        )}
      </div>
      <RoomDetailPane
        room={room}
        selected={selected}
        onDeselect={() => onSelect(null)}
        write={write}
        canSetup={canSetup}
      />
    </div>
  )
}
