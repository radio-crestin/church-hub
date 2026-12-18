import { useEffect, useState } from 'react'

import { useHasPermission } from '~/ui/PermissionGate'
import { ListeningStep } from './ListeningStep'
import { RingoutHistoryStep } from './RingoutHistoryStep'
import { RingoutSetupStep } from './RingoutSetupStep'
import { useMixingConsole } from '../../../hooks/useMixingConsole'
import { useRingOutStatus } from '../../hooks/useRingOutStatus'
import { useRingOuts } from '../../hooks/useRingOuts'
import type { RingOutStarted } from '../../ringout/types'
import type { Room } from '../../types'

interface RingoutTabProps {
  room: Room
}

/**
 * Ringing out a mic into a speaker mix: the mic, the mix and the limits;
 * the run followed live (the mic's spectrum under the notches, the gain
 * against its limit, each ring) and its outcome with Undo; then the room's
 * earlier ring-outs.
 */
export function RingoutTab({ room }: RingoutTabProps) {
  const canControl = useHasPermission('mixing.control')
  const { isConnected, mix } = useMixingConsole()
  const status = useRingOutStatus()
  const runs = useRingOuts(room.id).data ?? []
  const running = status?.running ? status : null
  // The run this page started: where it began and its ceiling, which a running run's status doesn't carry.
  const [started, setStarted] = useState<{
    ringOutId: string
    startDb: number
    maxDb: number
  } | null>(null)
  // The run followed: the one running now, else the last one seen running or started here.
  const [followedId, setFollowedId] = useState<string | null>(null)
  const runningId = running?.ringOutId
  useEffect(() => {
    if (runningId) setFollowedId(runningId)
  }, [runningId])
  const ended = running
    ? undefined
    : runs.find((run) => run.ringOutId === followedId)

  return (
    <div className="flex flex-col gap-3" data-testid="room-ringout">
      <RingoutSetupStep
        room={room}
        mix={mix}
        isConnected={isConnected}
        canControl={canControl}
        running={running !== null}
        onStarted={(run: RingOutStarted, maxDb: number) => {
          setStarted({
            ringOutId: run.ringOutId,
            startDb: run.progress.levelDb,
            maxDb,
          })
          setFollowedId(run.ringOutId)
        }}
      />
      <ListeningStep
        running={running}
        ended={ended?.state === 'running' ? undefined : ended}
        started={started}
        mix={mix}
        canControl={canControl}
      />
      <RingoutHistoryStep runs={runs} mix={mix} canControl={canControl} />
    </div>
  )
}
