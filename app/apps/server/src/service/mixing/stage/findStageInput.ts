import { inputSafety } from './inputSafety'
import { readLiveInputs } from './readLiveInputs'
import { readStage } from './readStage'
import { type StageQuery, stageReport } from './stageReport'
import type { StageMic } from './types'
import { currentSession } from '../console/consoleConnection'
import { consoleLayout } from '../console/consoleLayout'
import { findMicProfile } from '../equipment'
import { requireRoom } from '../memory'

/** A mic's type, from the mic itself or its library profile. */
const typed = (mic: StageMic): StageMic => ({
  ...mic,
  micType:
    mic.micType ??
    (mic.profileId ? findMicProfile(mic.profileId)?.micType : undefined),
})

/**
 * What is plugged into a channel, or which channel a mic or a source is on,
 * with what to check when tuning it; with the console connected, each
 * channel's live input, gain and phantom, checked against its mics.
 */
export async function findStageInput(
  roomId: string | undefined,
  query: StageQuery,
) {
  const room = requireRoom(roomId)
  const report = stageReport(readStage(room.id), query)
  const session = currentSession()
  if (!session || report.channels.length === 0)
    return { roomId: room.id, ...report }
  const live = await readLiveInputs(
    session,
    consoleLayout(session.address.kind).counts.channel,
  )
  const warnings = [...report.warnings]
  const channels = report.channels.map((c) => {
    const row = live.find((l) => l.channel === c.channel)
    if (!row) return c
    warnings.push(...inputSafety(row, c.mics.map(typed)))
    return { ...c, live: row }
  })
  return { roomId: room.id, ...report, channels, warnings }
}
