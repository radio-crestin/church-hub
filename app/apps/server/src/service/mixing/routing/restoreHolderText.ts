import type { RestoreOwnerKind } from './types'
import { type PlanText, text } from '../planText/planText'
import { rawText } from '../planText/rawText'
import { listRecordings } from '../recordings/listRecordings'

/** Who holds a restore point, said in the person's language: the recording "Sunday", the playback, the capture. */
export function restoreHolderText(
  owner: RestoreOwnerKind,
  ownerId: string,
): PlanText {
  if (owner === 'listening') return text('label.listeningHolder')
  if (owner !== 'recording') return text('label.playbackHolder')
  const name = listRecordings(ownerId)[0]?.name ?? ownerId
  return text('label.recordingHolder', { name: rawText(name) })
}
