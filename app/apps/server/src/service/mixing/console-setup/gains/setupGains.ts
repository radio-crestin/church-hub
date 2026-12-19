import { rawText } from '../../planText/rawText'
import { stageGains } from '../../recordings/analysis/stageGains'
import { channelText, setupText } from '../planner/setupText'
import type { ConsolePlan, SetupGains } from '../types'

/**
 * Preamp gains suggested from a recording (recording_gain_suggestions): the
 * given one, or the newest of this console with "newest". Told as a manual
 * step per channel that should move (on the channel its input lands on),
 * never written: the setup sets no gain. No recording: a warning.
 */
export async function setupGains(
  plan: ConsolePlan,
  gainsFrom: string,
): Promise<SetupGains> {
  const gains = await stageGains(
    gainsFrom === 'newest' ? {} : { recordingId: gainsFrom },
  )
  if (!gains.recording) {
    plan.warnings.push(setupText('noGainRecording'))
    return gains
  }
  const { name, date } = gains.recording
  plan.outputs.kept = plan.outputs.kept.map((line) =>
    line.startsWith('Preamp gain')
      ? `Preamp gain: suggested from the recording "${name}" of ${date} (gains), not written here: set each in the line check, at most 6 dB at a time; phantom power too.`
      : line,
  )
  const recording = { name: rawText(name), date }
  const moves = gains.channels.filter(
    (g) => g.changeDb !== 0 && g.suggestedGainDb !== null,
  )
  if (moves.length === 0) {
    plan.manualSteps.push(setupText('gainsUnchanged', recording))
    return gains
  }
  const on = (channel: number, recordedName: string) => {
    const planned = plan.channels.find((c) => c.fromChannel === channel)
    return planned
      ? channelText(planned.channel, planned.name)
      : channelText(channel, recordedName)
  }
  plan.manualSteps.push(
    setupText('gainsFrom', {
      ...recording,
      gains: moves.map((g) =>
        g.gainNowDb === null
          ? setupText('gainChange', {
              channel: on(g.channel, g.name),
              change: `${g.changeDb > 0 ? '+' : ''}${g.changeDb}`,
            })
          : setupText('gainOn', {
              channel: on(g.channel, g.name),
              from: g.gainNowDb,
              to: g.suggestedGainDb ?? g.gainNowDb,
            }),
      ),
    }),
  )
  return gains
}
