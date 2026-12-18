import { analyzeRecording } from './analyzeRecording'
import { formatClock } from './formatClock'
import { gainRole } from './gainRole'
import { gainSummary } from './gainSummary'
import type { GainSuggestion, InputGain } from './gainTypes'
import { recordingDate } from './recordingDate'
import { sceneHeadampGain } from './sceneHeadampGain'
import { suggestGain } from './suggestGain'
import { trackTap } from './trackTap'
import { getRecording } from '../getRecording'
import { mixerStateAt } from '../timeline/mixerStateAt'

/** Today's console: each channel's preamp and gain, and its name. */
export interface ConsoleNow {
  gains: Map<number, InputGain>
  names: Record<string, string>
}

export interface GainOptions {
  /** Only these channels. */
  channels?: number[]
  /** Today's gains; without them the changes are relative to the recording's gains. */
  now?: ConsoleNow
  /** Gains at recording time the user gave, by channel (an imported session has none of its own). */
  gainsThen?: Record<number, number>
}

export interface RecordingGains {
  recording: {
    id: string
    name: string
    date: string
    durationMs: number
    imported: boolean
  }
  /** Where to listen before changing anything: the loudest section. */
  loudest: { startMs: number; endMs: number; clock: string } | null
  channels: Array<
    GainSuggestion & {
      track: number
      /** Peak and 99th percentile over the loudest section. */
      loudestSection?: { peakDbfs: number; p99Dbfs: number }
      /** Other channels on the same input: they change with it. */
      sharesInputWith?: number[]
      tap?: string
    }
  >
  /** What the recording would change, in words: the comparison with today's gains. */
  summary: string[]
  warnings: string[]
}

/** A DAW's default track name ("Track 5") says nothing: the console's name for the channel does. */
const GENERIC_NAME = /^(track|audio|pista|spur)\s*\d+( [LR])?$/i

/** Gain suggestions per channel from a recording's levels, against the gains it was recorded at and today's. */
export async function recordingGains(
  recordingId: string,
  options: GainOptions = {},
  signal?: AbortSignal,
): Promise<RecordingGains> {
  const recording = getRecording(recordingId)
  const analysis = await analyzeRecording(recordingId, {}, signal)
  const loudest = analysis.sections.find((s) => s.loudest) ?? null
  const then = mixerStateAt(recordingId, loudest?.startMs ?? 0)
  const kind = recording.imported ? 'imported recording' : 'recording'
  const from = `the ${kind} of ${recordingDate(recording)}${loudest ? ` (loudest at ${formatClock(loudest.startMs)})` : ''}`
  const warnings: string[] = []
  if (!then && !options.gainsThen) {
    warnings.push(
      `"${recording.name}" has no mixer state (${recording.imported ? 'an imported session' : "the console couldn't be read when it started"}): the gains it was recorded at are unknown. Ask the user, or take the suggestions as relative to today's gains.`,
    )
  }
  if (!options.now) {
    warnings.push(
      "Today's gains weren't read: the changes are relative to the recording's gains.",
    )
  }
  const channels: RecordingGains['channels'] = []
  for (const track of analysis.tracks) {
    const recorded = recording.tracks.find((t) => t.index === track.index)
    if (!recorded || track.findings[0] === 'silent') continue
    const channel = recorded.channels[0] ?? recorded.channel
    const wanted = options.channels
    if (
      wanted?.length &&
      !recorded.channels.concat(channel).some((c) => wanted.includes(c))
    ) {
      continue
    }
    const gThen = then ? sceneHeadampGain(then.lines, then.family, channel) : {}
    const gNow = options.now?.gains.get(channel) ?? {}
    const gainThenDb = options.gainsThen?.[channel] ?? gThen.gainDb
    const generic = GENERIC_NAME.test(recorded.name.trim())
    const channelName = generic
      ? options.now?.names[String(channel)] ||
        recording.channelNames[String(channel)]
      : undefined
    const name = recorded.link?.name ?? (channelName || recorded.name)
    const suggestion = suggestGain({
      channel,
      name,
      role: gainRole(`${recorded.name} ${recorded.link?.name ?? ''}`),
      peakDbfs: track.levels.peakDbfs,
      p99Dbfs: track.levels.p99Dbfs,
      ...(gainThenDb !== undefined && { gainThenDb }),
      ...(gNow.gainDb !== undefined && { gainNowDb: gNow.gainDb }),
      from,
    })
    if (
      gThen.input !== undefined &&
      gNow.input !== undefined &&
      gThen.input !== gNow.input
    ) {
      suggestion.warnings.push(
        `Ch ${channel} took preamp ${gThen.input} when recorded and takes preamp ${gNow.input} now: check it is the same source.`,
      )
    }
    const shares =
      recorded.channels.length > 1
        ? recorded.channels.filter((c) => c !== channel)
        : undefined
    const tap = trackTap(recording, track.index)
    channels.push({
      ...suggestion,
      track: track.index,
      ...(track.loudestSection && { loudestSection: track.loudestSection }),
      ...(shares && { sharesInputWith: shares }),
      ...(tap && { tap }),
    })
  }
  return {
    recording: {
      id: recording.id,
      name: recording.name,
      date: recordingDate(recording),
      durationMs: recording.durationMs,
      imported: Boolean(recording.imported),
    },
    loudest: loudest && {
      startMs: loudest.startMs,
      endMs: loudest.endMs,
      clock: `${formatClock(loudest.startMs)}–${formatClock(loudest.endMs)}`,
    },
    channels,
    summary: gainSummary(channels, recording),
    warnings,
  }
}
