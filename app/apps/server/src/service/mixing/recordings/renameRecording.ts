import { getRecording } from './getRecording'
import type { Recording } from './types'
import { upsertRecording } from './upsertRecording'
import { MixingInputError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'

export function renameRecording(id: string, name: string): Recording {
  const recording = getRecording(id)
  const clean = name.trim()
  if (!clean) throw new MixingInputError('A recording needs a name.')
  upsertRecording({
    ...recording,
    name: clean.slice(0, 200),
    // A listen's take renamed has the person's name now, not Church Hub's own.
    listen: recording.listen && { ...recording.listen, named: true },
    updatedAt: new Date().toISOString(),
  })
  emitMixingEvent({ type: 'recordings' })
  return getRecording(id)
}
