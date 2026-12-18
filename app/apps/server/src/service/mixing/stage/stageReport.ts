import { type DiPair, diPair } from './diPair'
import { inputConflicts } from './inputConflicts'
import { knownIds } from './knownIds'
import { type MicPair, micPair } from './micPair'
import { micTypeAdvice } from './micTypeAdvice'
import { onChannel } from './onChannel'
import {
  SOURCE_STARTING_POINTS,
  type StartingPoint,
} from './sourceStartingPoints'
import type { SourceKind, Stage, StageMic, StageSource } from './types'
import { MixingInputError } from '../console/mixingErrors'

export interface ChannelReport {
  channel: number
  mics: StageMic[]
  /** Sources reaching this channel, through a mic or DI'd straight in. */
  sources: StageSource[]
  start?: StartingPoint & { kind: SourceKind; micAdvice: string[] }
}

export interface StageReport {
  channels: ChannelReport[]
  mics: StageMic[]
  sources: (StageSource & {
    partOf?: string
    pieces: string[]
    micIds: string[]
  })[]
  micPairs: MicPair[]
  diPairs: DiPair[]
  /** Speakers each mic hears too well: none until the room has speakers. */
  feedback: never[]
  feedbackCheck: string[]
  warnings: string[]
}

export type StageQuery =
  | { channel: number }
  | { micId: string }
  | { sourceId: string }

/** A source and its pieces (a kit's drums), whose mics are tuned together. */
function family(stage: Stage, source: StageSource): StageSource[] {
  return [
    source,
    ...stage.sources
      .filter((s) => s.partOfId === source.id)
      .flatMap((s) => family(stage, s)),
  ]
}

function channelReport(stage: Stage, channel: number): ChannelReport {
  const linked = onChannel(stage, channel)
  const viaMics = linked.mics.flatMap((m) =>
    stage.sources.filter((s) => s.id === m.sourceId),
  )
  const sources = [
    ...new Map([...viaMics, ...linked.sources].map((s) => [s.id, s])).values(),
  ]
  const kind = sources[0]?.kind
  return {
    channel,
    mics: linked.mics,
    sources,
    ...(kind && {
      start: {
        kind,
        ...SOURCE_STARTING_POINTS[kind],
        micAdvice: linked.mics.flatMap(micTypeAdvice),
      },
    }),
  }
}

/**
 * Everything linked to a channel, a mic or a source, with what to check when
 * tuning it: mics sharing a source (time and polarity), a close mic and its
 * DI, starting points from the source kind and the mic type, and what is
 * missing or wired twice.
 */
export function stageReport(stage: Stage, query: StageQuery): StageReport {
  const mics = new Map<string, StageMic>()
  const sources = new Map<string, StageSource>()
  const findSource = (id?: string) => stage.sources.find((s) => s.id === id)
  const addSource = (source?: StageSource) => {
    if (!source) return
    const top = source.partOfId
      ? (findSource(source.partOfId) ?? source)
      : source
    for (const s of family(stage, top)) sources.set(s.id, s)
  }
  if ('channel' in query) {
    const linked = onChannel(stage, query.channel)
    for (const m of linked.mics) {
      mics.set(m.id, m)
      addSource(findSource(m.sourceId))
    }
    linked.sources.forEach(addSource)
  } else if ('micId' in query) {
    const mic = stage.mics.find((m) => m.id === query.micId)
    if (!mic)
      throw new MixingInputError(
        `Mic "${query.micId}" not found. Known mics: ${knownIds(stage.mics)}`,
      )
    mics.set(mic.id, mic)
    addSource(findSource(mic.sourceId))
  } else {
    const source = findSource(query.sourceId)
    if (!source)
      throw new MixingInputError(
        `Source "${query.sourceId}" not found. Known sources: ${knownIds(stage.sources)}`,
      )
    addSource(source)
  }
  for (const m of stage.mics)
    if (m.sourceId && sources.has(m.sourceId)) mics.set(m.id, m)

  const micList = [...mics.values()]
  const sourceList = [...sources.values()]
  // Mics on one source, and a piece's close mic against its kit's overheads.
  const micPairs = sourceList.flatMap((s) => {
    const own = micList.filter((m) => m.sourceId === s.id)
    const overall = s.partOfId
      ? micList.filter((m) => m.sourceId === s.partOfId)
      : []
    return [
      ...own.flatMap((a, i) => own.slice(i + 1).map((b) => micPair(s, a, b))),
      ...own.flatMap((a) => overall.map((b) => micPair(s, a, b, a))),
    ]
  })
  const diPairs = sourceList.flatMap((s) =>
    (s.inputs ?? []).flatMap((di) =>
      micList.filter((m) => m.sourceId === s.id).map((m) => diPair(s, m, di)),
    ),
  )
  const channelNumbers = new Set<number>([
    ...('channel' in query ? [query.channel] : []),
    ...micList.flatMap((m) => (m.input ? [m.input.channel] : [])),
    ...sourceList.flatMap((s) => (s.inputs ?? []).map((i) => i.channel)),
  ])
  const channels = [...channelNumbers]
    .sort((a, b) => a - b)
    .map((channel) => channelReport(stage, channel))
  const warnings = [
    ...('channel' in query &&
    channels[0] &&
    !channels[0].mics.length &&
    !channels[0].sources.length
      ? [
          `nothing on the stage is linked to Ch ${query.channel}: ask what is plugged in and add it (room_set_mic / room_set_source)`,
        ]
      : []),
    ...micList
      .filter((m) => !m.input)
      .map(
        (m) =>
          `mic "${m.name}" has no input yet: ask which channel it is plugged into (room_list_inputs)`,
      ),
    ...sourceList
      .filter(
        (s) =>
          !s.inputs?.length &&
          !micList.some((m) => m.sourceId === s.id) &&
          s.kind !== 'drum-kit',
      )
      .map(
        (s) =>
          `source "${s.name}" reaches no channel: link a mic to it or give it a DI input`,
      ),
    ...inputConflicts(stage),
  ]
  return {
    channels,
    mics: micList,
    sources: sourceList.map((s) => ({
      ...s,
      ...(s.partOfId && { partOf: findSource(s.partOfId)?.name }),
      pieces: stage.sources.filter((p) => p.partOfId === s.id).map((p) => p.id),
      micIds: micList.filter((m) => m.sourceId === s.id).map((m) => m.id),
    })),
    micPairs,
    diPairs,
    feedback: [],
    feedbackCheck: [
      'Church Hub has no speakers in its room model yet: feedback paths are not checked. Ring the system out by ear.',
    ],
    warnings,
  }
}
