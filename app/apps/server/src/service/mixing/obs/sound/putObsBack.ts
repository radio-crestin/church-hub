import { churchHubRoute } from './routes/churchHubRoute'
import { takeMixOut } from './routes/takeMixOut'
import { setMuted } from './setMuted'
import { showHidden } from './showHidden'
import { readObsSound } from './store/readObsSound'
import { upsertObsSound } from './store/upsertObsSound'
import { switchingObs } from './switchingObs'
import type { BroadcastWriter } from '../../broadcast/changes/types'
import { OBS_FEED, OBS_STRAIGHT } from '../../broadcast/output/obsFeedNames'
import { MixingConflictError } from '../../console/mixingErrors'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { isVirtualMixer } from '../../mixers/virtual/isVirtualMixer'
import { text } from '../../planText/planText'
import { ifInObs } from '../inventory/ifInObs'
import { removeInput } from '../inventory/removeInput'
import { obsRequester } from '../obsRequester'
import { requireOwnSound } from '../owner/requireOwnSound'
import { saveSyncState, syncState } from '../run/syncState'
import { placeCameras } from '../sync/placeCameras'
import { setAudioOffset } from '../sync/setAudioOffset'

/**
 * Puts OBS back as it was before Church Hub first set its sound: what was heard is heard again, what Church Hub made
 * is taken out, and each sync offset and camera delay is the one it had. What was removed from OBS since stays so.
 */
export async function putObsBack(writer: BroadcastWriter): Promise<void> {
  const obs = obsRequester()
  await requireOwnSound(obs)
  if (serviceLiveNow()) {
    throw new MixingConflictError(
      'A service is live: OBS is put back once it ends.',
      text('obsSound.live'),
    )
  }
  await switchingObs(async () => {
    const { before } = readObsSound()
    if (!before) {
      throw new MixingConflictError(
        'Church Hub set no sound in OBS: there is nothing to put back.',
        text('obsSound.nothingToPutBack'),
      )
    }
    // It played the mix already: that is heard again before the rest goes.
    const mixAgain = before.source === 'church-hub'
    if (mixAgain) {
      const { mixer } = before
      await churchHubRoute.start(
        writer,
        mixer && isVirtualMixer(mixer) ? mixer : undefined,
      )
    }
    const { inputs } = await obs.request<{ inputs: { inputName: string }[] }>(
      'GetInputList',
    )
    const there = new Set(inputs.map((input) => input.inputName))
    const sounds = before.sounds.filter(({ name }) => there.has(name))
    const ours = [OBS_STRAIGHT, ...(mixAgain ? [] : [OBS_FEED])].filter(
      (name) => there.has(name),
    )
    // Together: never both, never none.
    await Promise.all([
      ...sounds.map(({ name, muted }) => setMuted(obs, name, muted)),
      ...ours.map((name) => ifInObs(setMuted(obs, name, true))),
      // AI Mixing was hidden for the mix already.
      ...(mixAgain ? [] : [showHidden()]),
    ])
    upsertObsSound({
      source: before.source,
      // Still muted for the mix: heard again when it leaves OBS.
      muted: mixAgain
        ? readObsSound().muted.filter(({ name }) =>
            sounds.some((sound) => sound.name === name && sound.muted),
          )
        : [],
      waiting: null,
      waitingMixer: null,
      failed: null,
    })
    if (!mixAgain) await takeMixOut(writer, before.mix)
    if (there.has(OBS_STRAIGHT)) {
      await removeInput(obs, OBS_STRAIGHT)
    }
    const state = syncState()
    state.sounds = before.held
    saveSyncState()
    for (const { name, offsetMs } of sounds) {
      if (offsetMs !== undefined) await setAudioOffset(obs, name, offsetMs)
    }
    await placeCameras(
      obs,
      before.cameras.filter(({ name }) => there.has(name)),
    )
    upsertObsSound({ before: null, chosen: true })
  })
}
