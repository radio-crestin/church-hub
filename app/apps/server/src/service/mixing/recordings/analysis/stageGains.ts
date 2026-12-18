import { consoleGainsNow } from './consoleGainsNow'
import { recordingDate } from './recordingDate'
import {
  type ConsoleNow,
  type RecordingGains,
  recordingGains,
} from './recordingGains'
import { recordingsForGains } from './recordingsForGains'
import { currentSession } from '../../console/consoleConnection'
import { getActiveConsole } from '../../tools/getActiveConsole'
import { getRecording } from '../getRecording'
import { channelNamesNow } from '../recorder/channelNamesNow'

export interface StageGainOptions {
  recordingId?: string
  channels?: number[]
  gainsThen?: Record<number, number>
}

/** Today's gains of the console a recording was made on, when it is the one connected; else null (and why). */
async function consoleNow(
  consoleId: string | null,
  channels: number[],
): Promise<{ now: ConsoleNow | null; why?: string }> {
  const session = currentSession()
  if (!session) return { now: null }
  const active = getActiveConsole().console?.id ?? null
  if (consoleId !== null && active !== consoleId) {
    return {
      now: null,
      why: "It was recorded on another console than the one connected: today's gains are left out.",
    }
  }
  return {
    now: {
      gains: await consoleGainsNow(session, channels),
      names: channelNamesNow(),
    },
  }
}

/**
 * Gains from the given recording, or the newest finished one of the connected console with tracks on the channels;
 * compared with today's gains when that console is connected. When there is none, what to do instead (a live test).
 */
export async function stageGains(
  options: StageGainOptions,
  signal?: AbortSignal,
): Promise<
  | (RecordingGains & {
      others: Array<{ id: string; name: string; date: string }>
    })
  | { recording: null; message: string }
> {
  const active = getActiveConsole().console?.id ?? null
  const candidates = options.recordingId
    ? []
    : recordingsForGains(active, options.channels)
  const id = options.recordingId ?? candidates[0]?.id
  if (!id) {
    return {
      recording: null,
      message:
        'No finished recording of this console has tracks on these channels: set the gains from a live test (ask for sound at performance level and read the meters).',
    }
  }
  const recording = getRecording(id)
  const channels = [...new Set(recording.tracks.flatMap((t) => t.channels))]
  const { now, why } = await consoleNow(recording.device.consoleId, channels)
  const gains = await recordingGains(
    id,
    {
      channels: options.channels,
      gainsThen: options.gainsThen,
      ...(now && { now }),
    },
    signal,
  )
  return {
    ...gains,
    warnings: why ? [why, ...gains.warnings] : gains.warnings,
    others: candidates
      .slice(1, 6)
      .map((r) => ({ id: r.id, name: r.name, date: recordingDate(r) })),
  }
}
