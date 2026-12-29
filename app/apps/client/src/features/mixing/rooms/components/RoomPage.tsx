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
import { useMixerTraits } from '../../hooks/useMixerTraits'
import { PhoneLineCheckCard } from '../../signal/components/PhoneLineCheckCard'
import { ROOM_TABS, type RoomPart, type RoomTab } from '../constants'
import type { Room, RoomItem } from '../types'

interface RoomPageProps {
  room: Room & { active: boolean }
  isLast: boolean
  canSetup: boolean
  onDeleted: () => void
}

const TABS = Object.keys(ROOM_TABS) as RoomTab[]

/** Parts that write to the mixer's sound: only on one they work with. */
const MEASURES: readonly RoomPart[] = ['measurement', 'ringout']

/**
 * One room: its header, then what it is for, in tabs: its plan (from above, in
 * 3D, in pictures), measuring it and the results, stopping feedback, and
 * checking the mics and their cables with a phone.
 */
export function RoomPage({ room, isLast, canSetup, onDeleted }: RoomPageProps) {
  const { t } = useTranslation('mixing')
  const traits = useMixerTraits()
  const partsOf = (tab: RoomTab): readonly RoomPart[] =>
    traits?.roomMeasurement === false
      ? ROOM_TABS[tab].filter((part) => !MEASURES.includes(part))
      : ROOM_TABS[tab]
  const tabs = TABS.filter((tab) => partsOf(tab).length > 0)
  const [part, setPart] = useState<RoomPart>('floor')
  const tab = tabs.find((each) => partsOf(each).includes(part)) ?? 'plan'
  const [selected, setSelected] = useState<RoomItem | null>(null)
  const [editing, setEditing] = useState(false)
  const [measurementId, setMeasurementId] = useState<string | null>(null)

  const added = (item: RoomItem) => {
    setPart('floor')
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
        options={tabs}
        value={tab}
        onChange={(next) => setPart(partsOf(next)[0] ?? 'floor')}
        optionLabel={(option) => t(`rooms.tabs.${option}`)}
        testId="room-tab"
      />
      {partsOf(tab).length > 1 && (
        <SegmentedTabs
          label={t(`rooms.tabs.${tab}`)}
          options={partsOf(tab)}
          value={part}
          onChange={setPart}
          optionLabel={(option) => t(`rooms.parts.${option}`)}
          testId="room-part"
          size="sm"
        />
      )}
      {part === 'floor' && (
        <PlanTab
          room={room}
          selected={selected}
          onSelect={setSelected}
          onEditRoom={() => setEditing(true)}
          canSetup={canSetup}
        />
      )}
      {part === 'pictures' && <PicturesTab room={room} canSetup={canSetup} />}
      {part === 'measurement' && (
        <MeasurementTab
          room={room}
          canSetup={canSetup}
          onOpenResults={(id) => {
            setMeasurementId(id)
            setPart('acoustics')
          }}
        />
      )}
      {part === 'ringout' && <RingoutTab room={room} />}
      {part === 'cables' && <PhoneLineCheckCard />}
      {part === 'view3d' && (
        <View3dTab
          room={room}
          onEditRoom={() => setEditing(true)}
          onShowPlan={() => setPart('floor')}
          canSetup={canSetup}
        />
      )}
      {part === 'acoustics' && (
        <AcousticsTab
          room={room}
          picked={measurementId}
          onPick={setMeasurementId}
        />
      )}
    </section>
  )
}
