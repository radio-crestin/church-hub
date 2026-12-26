import { liveRun, patchRun } from './syncState'
import { MixingConflictError } from '../../console/mixingErrors'
import { obsRequester } from '../obsRequester'

/**
 * The first round was heard: the mixer's sound by its other way into OBS takes over for the second one. What it
 * mutes and unmutes goes on the list of what to put back first.
 */
export async function switchSyncSound(token: string): Promise<{ ok: true }> {
  const run = liveRun()
  if (!run || run.token !== token) {
    throw new MixingConflictError('This sync test is over: start a new one.')
  }
  const { other, restore, audio } = run
  if (run.status !== 'recording' || !other || !restore) return { ok: true }
  if (!restore.unmuted.includes(audio.name)) restore.muted.push(audio.name)
  if (!restore.muted.includes(other.name)) restore.unmuted.push(other.name)
  patchRun({})
  const obs = obsRequester()
  await obs.request('SetInputMute', { inputName: audio.name, inputMuted: true })
  await obs.request('SetInputMute', {
    inputName: other.name,
    inputMuted: false,
  })
  return { ok: true }
}
