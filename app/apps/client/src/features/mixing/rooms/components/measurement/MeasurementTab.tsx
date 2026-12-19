import { useState } from 'react'

import { useHasPermission } from '~/ui/PermissionGate'
import { HistoryStep } from './HistoryStep'
import { LevelStep } from './LevelStep'
import { MicStep } from './MicStep'
import { SpeakersStep } from './SpeakersStep'
import { PhoneLineCheckCard } from '../../../signal/components/PhoneLineCheckCard'
import { useCaptureSetups } from '../../hooks/useCaptureSetups'
import type { Room } from '../../types'

interface MeasurementTabProps {
  room: Room
  canSetup: boolean
  onOpenResults: (measurementId: string) => void
}

/**
 * Measuring a room: the measurement mic and its console input, its level
 * checked, the speakers swept and analysed, then the room's measurements,
 * each opened in Acoustics. The
 * phone line check sits below: it checks the stage mics, not the room.
 */
export function MeasurementTab({
  room,
  canSetup,
  onOpenResults,
}: MeasurementTabProps) {
  const canControl = useHasPermission('mixing.control')
  const setups = useCaptureSetups().data ?? []
  const [picked, setPicked] = useState<string | null>(null)
  const setup = setups.find((s) => s.id === picked) ?? setups[0]

  return (
    <div className="flex flex-col gap-3" data-testid="room-measurement">
      <MicStep
        setups={setups}
        setup={setup}
        onPick={setPicked}
        canSetup={canSetup}
        canControl={canControl}
      />
      <LevelStep setup={setup} canControl={canControl} />
      <SpeakersStep
        key={room.id}
        room={room}
        setup={setup}
        canControl={canControl}
        onOpenResults={onOpenResults}
      />
      <HistoryStep room={room} onOpen={onOpenResults} />
      <PhoneLineCheckCard />
    </div>
  )
}
