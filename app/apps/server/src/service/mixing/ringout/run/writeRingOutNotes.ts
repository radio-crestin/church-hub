import { summarizeRingOut } from './summarizeRingOut'
import type { RingOutRecord } from './types'
import type { ToolCaller } from '../../mcp/types'
import { addObservationAs, roomMemorySource } from '../../memory'
import { onChannel } from '../../stage/onChannel'
import { readStage } from '../../stage/readStage'
import { setStageMic } from '../../stage/setStageMic'
import { writerName } from '../../tools/stage/writerName'

/** Keeps what a ring-out found: in the room's memory (topic `feedback`) and a dated line in the notes of the mic on that channel. */
export function writeRingOutNotes(
  record: RingOutRecord,
  caller: ToolCaller,
): string[] {
  const summary = summarizeRingOut(record)
  addObservationAs(caller, roomMemorySource(record.roomId), {
    topic: 'feedback',
    text: summary,
  })
  const written = ['room']
  const mics = onChannel(readStage(record.roomId), record.micChannel).mics
  for (const mic of mics) {
    setStageMic(
      record.roomId,
      { id: mic.id, appendNote: summary },
      writerName(caller),
    )
    written.push(`mic ${mic.name}`)
  }
  return written
}
