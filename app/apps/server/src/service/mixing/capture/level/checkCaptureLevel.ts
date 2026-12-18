import { randomUUID } from 'node:crypto'

import { levelAdvice } from './levelAdvice'
import { suggestGain } from './suggestGain'
import { MixingInputError } from '../../console/mixingErrors'
import { judgeInput } from '../../signal/levels/judgeInput'
import { levelStats } from '../../signal/levels/levelStats'
import { listenToInputs } from '../../signal/levels/listenToInputs'
import {
  type SimulatedPhone,
  simulatedLevels,
} from '../../signal/levels/simulatedLevels'
import { getCaptureSetup } from '../getCaptureSetup'
import { requireSetupConsole } from '../mixer/requireSetupConsole'
import type { LevelCheck } from '../types'
import { upsertCaptureSetup } from '../upsertCaptureSetup'

export interface LevelCheckOptions {
  seconds: number
  /** A dry run: the channel reads this level, no console needed. */
  simulate?: Pick<SimulatedPhone, 'levelDbfs' | 'noiseFloorDbfs'>
  abort?: AbortSignal
}

/**
 * Listens to a "mixer" setup's mic on the console's input meter of its
 * channel (pre-fader) while someone talks, claps or plays pink noise at it,
 * judges the level (judgeInput: pauses gated out, a mic heard on another
 * channel named) and suggests a preamp gain. Kept as the setup's last check.
 * The computer's own capture is checked once Church Hub records audio
 * (CH-292): an interface setup has nothing to read until then.
 */
export async function checkCaptureLevel(
  setupId: string,
  options: LevelCheckOptions,
) {
  const setup = getCaptureSetup(setupId)
  const mixer = setup.mixer
  if (setup.route !== 'mixer' || !mixer) {
    throw new MixingInputError(
      `${setup.name} records through an audio interface: its level is checked once Church Hub records audio from the computer`,
    )
  }
  const channel = mixer.channel ?? mixer.input
  if (!options.simulate) requireSetupConsole(mixer)
  const heard = options.simulate
    ? await simulatedLevels(
        channel,
        options.simulate,
        options.seconds,
        0,
        undefined,
        options.abort,
      )
    : await listenToInputs(
        `capture-level-${randomUUID()}`,
        options.seconds * 1000,
        { signal: options.abort },
      )
  const target = heard.find((l) => l.channel === channel) ?? {
    channel,
    ...levelStats([]),
  }
  const check = judgeInput(target, heard)
  const advice = levelAdvice(check, setup)
  const suggestedGainDb = suggestGain(check, mixer.gainDb)
  const lastLevelCheck: LevelCheck = {
    date: new Date().toISOString(),
    peakDbfs: check.level.peakDbfs,
    activeDbfs: check.level.activeDbfs,
    ...(check.level.noiseFloorDbfs !== undefined && {
      noiseFloorDbfs: check.level.noiseFloorDbfs,
    }),
    verdict: check.verdict,
    advice,
    source: options.simulate ? 'simulated' : 'console-meter',
  }
  upsertCaptureSetup({
    ...setup,
    lastLevelCheck,
    updatedAt: new Date().toISOString(),
  })
  return {
    channel,
    ...lastLevelCheck,
    ...(check.louderOn !== undefined && { louderOn: check.louderOn }),
    ...(suggestedGainDb !== undefined && { suggestedGainDb }),
    ...(!mixer.configuredAt && {
      warning:
        'The input is not configured (capture_configure_mixer_input): its gain, phantom and processing may not be the setup’s yet.',
    }),
  }
}
