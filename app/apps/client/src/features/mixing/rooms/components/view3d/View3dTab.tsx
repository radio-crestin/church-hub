import { lazy, Suspense, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { View3dBoundary } from './View3dBoundary'
import type { Room } from '../../types'
import { floorOutline } from '../../utils/floorOutline'
import { NoFloor } from '../plan/NoFloor'

// three.js loads only when someone opens this tab.
const Room3dCanvas = lazy(() => import('./Room3dCanvas'))

interface View3dTabProps {
  room: Room
  onEditRoom: () => void
  onShowPlan: () => void
  canSetup: boolean
}

/** The room in 3D: its model when an agent has made one, else the box of its size. */
export function View3dTab({
  room,
  onEditRoom,
  onShowPlan,
  canSetup,
}: View3dTabProps) {
  const { t } = useTranslation('mixing')
  // The scene is built again only when the room itself changes.
  const floor = useMemo(() => floorOutline(room), [room])
  const box =
    'relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-line bg-app lg:aspect-auto lg:min-h-[22rem] lg:flex-1'
  if (!floor) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <div className={box}>
          <NoFloor onEditRoom={onEditRoom} canSetup={canSetup} />
        </div>
      </div>
    )
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {/* No WebGL or no chunk: a notice in the tab, never the whole page's error. */}
      <View3dBoundary onShowPlan={onShowPlan}>
        <div className={box}>
          <Suspense fallback={null}>
            <Room3dCanvas room={room} floor={floor} />
          </Suspense>
        </div>
        <p className="text-xs text-fg-hint">
          {t(
            room.geometry ? 'rooms.view3d.fromModel' : 'rooms.view3d.fromSize',
          )}
        </p>
      </View3dBoundary>
    </div>
  )
}
