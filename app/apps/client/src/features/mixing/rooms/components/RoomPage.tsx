import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AcousticsTab } from './acoustics/AcousticsTab'
import { RoomHeader } from './header/RoomHeader'
import { MeasurementTab } from './measurement/MeasurementTab'
import { PicturesTab } from './pictures/PicturesTab'
import { PlanTab } from './plan/PlanTab'
import { RingoutTab } from './ringout/RingoutTab'
import { View3dTab } from './view3d/View3dTab'
import { SegmentedTabs } from '../../agents/components/SegmentedTabs'
import { MixingNotice } from '../../components/MixingNotice'
import { ROOM_TABS, type RoomTab } from '../constants'
import type { Room, RoomItem } from '../types'

interface RoomPageProps {
  room: Room & { active: boolean }
  isLast: boolean
  canSetup: boolean
  onDeleted: () => void
}

/** One room: its header, then its plan, 3D view, pictures, acoustics, measurement and ring-out in tabs. */
export function RoomPage({ room, isLast, canSetup, onDeleted }: RoomPageProps) {
  const { t } = useTranslation('mixing')
  const [tab, setTab] = useState<RoomTab>('plan')
  const [selected, setSelected] = useState<RoomItem | null>(null)
  const [editing, setEditing] = useState(false)
  const [measurementId, setMeasurementId] = useState<string | null>(null)

  const added = (item: RoomItem) => {
    setTab('plan')
    setSelected(item)
  }

  return (
    <section
      aria-label={room.name}
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 rounded-xl border border-line bg-panel p-3 *:shrink-0 sm:p-4 lg:overflow-y-auto"
      data-testid={`room-page-${room.id}`}
    >
      <RoomHeader
        room={room}
        isLast={isLast}
        canSetup={canSetup}
        onAdded={added}
        onDeleted={onDeleted}
        editing={editing}
        setEditing={setEditing}
      />
      {!canSetup && (
        <MixingNotice testId="room-locked">
          {t('notice.setupLocked')}
        </MixingNotice>
      )}
      <SegmentedTabs
        label={t('rooms.tabs.label')}
        options={ROOM_TABS}
        value={tab}
        onChange={setTab}
        optionLabel={(option) => t(`rooms.tabs.${option}`)}
        testId="room-tab"
      />
      {tab === 'plan' && (
        <PlanTab
          room={room}
          selected={selected}
          onSelect={setSelected}
          onEditRoom={() => setEditing(true)}
          canSetup={canSetup}
        />
      )}
      {tab === 'pictures' && <PicturesTab room={room} canSetup={canSetup} />}
      {tab === 'measurement' && (
        <MeasurementTab
          room={room}
          canSetup={canSetup}
          onOpenResults={(id) => {
            setMeasurementId(id)
            setTab('acoustics')
          }}
        />
      )}
      {tab === 'ringout' && <RingoutTab room={room} />}
      {tab === 'view3d' && (
        <View3dTab
          room={room}
          onEditRoom={() => setEditing(true)}
          onShowPlan={() => setTab('plan')}
          canSetup={canSetup}
        />
      )}
      {tab === 'acoustics' && (
        <AcousticsTab
          room={room}
          picked={measurementId}
          onPick={setMeasurementId}
        />
      )}
    </section>
  )
}
