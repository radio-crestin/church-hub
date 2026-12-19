import { type HearOptions, hearMic } from './hearMic'
import { levelAdvice } from './levelAdvice'
import { suggestGain } from './suggestGain'
import { judgeInput } from '../../signal/levels/judgeInput'
import { levelStats } from '../../signal/levels/levelStats'
import { getCaptureSetup } from '../getCaptureSetup'
import { requireSetupConsole } from '../mixer/requireSetupConsole'
import type { LevelCheck } from '../types'
import { upsertCaptureSetup } from '../upsertCaptureSetup'

export type LevelCheckOptions = HearOptions

/**
 * Listens to a setup's mic while someone talks, claps or plays pink noise at
 * it: a "mixer" setup on the console's input meter of its channel
 * (pre-fader), an interface setup recorded through the computer's sound
 * card; from now, or from a tap on the phone page (startOn). Judges the
 * level (judgeInput: pauses gated out, a mic heard on another console
 * channel named) and suggests a preamp gain, or for an interface the change
 * to make on its gain knob. Kept as the setup's last check.
 */
export async function checkCaptureLevel(
  setupId: string,
  options: LevelCheckOptions,
) {
  const setup = getCaptureSetup(setupId)
  const mixer = setup.route === 'mixer' ? setup.mixer : undefined
  if (mixer && !options.simulate) requireSetupConsole(mixer)
  // The console's strip, or the sound card's input.
  const channel = mixer
    ? (mixer.channel ?? mixer.input)
    : setup.computer.inputChannel
  const heard = await hearMic(setup, channel, options)
  if ('cancelled' in heard) return heard
  const target = heard.levels.find((l) => l.channel === channel) ?? {
    channel,
    ...levelStats([]),
  }
  const check = judgeInput(target, mixer ? heard.levels : [target])
  const advice = levelAdvice(check, setup)
  const suggestedGainDb = mixer ? suggestGain(check, mixer.gainDb) : undefined
  const gainChangeDb =
    !mixer && check.verdict !== 'ok' && check.verdict !== 'no-signal'
      ? check.suggestedTrimDb
      : undefined
  const lastLevelCheck: LevelCheck = {
    date: new Date().toISOString(),
    peakDbfs: check.level.peakDbfs,
    activeDbfs: check.level.activeDbfs,
    ...(check.level.noiseFloorDbfs !== undefined && {
      noiseFloorDbfs: check.level.noiseFloorDbfs,
    }),
    verdict: check.verdict,
    advice,
    source: options.simulate
      ? 'simulated'
      : mixer
        ? 'console-meter'
        : 'sound-card',
  }
  upsertCaptureSetup({
    ...setup,
    lastLevelCheck,
    updatedAt: new Date().toISOString(),
  })
  return {
    channel,
    ...(!mixer && {
      device: setup.computer.inputDevice,
      inputChannel: setup.computer.inputChannel,
    }),
    ...lastLevelCheck,
    ...(check.louderOn !== undefined && { louderOn: check.louderOn }),
    ...(suggestedGainDb !== undefined && { suggestedGainDb }),
    ...(gainChangeDb !== undefined && { gainChangeDb }),
    ...(heard.tappedAtMs !== undefined && {
      tappedAtMs: heard.tappedAtMs,
      startedAfterTapMs: heard.startedAfterTapMs,
    }),
    ...(mixer &&
      !mixer.configuredAt && {
        warning:
          'The input is not configured (capture_configure_mixer_input): its gain, phantom and processing may not be the setup’s yet.',
      }),
  }
}
