import type { LiveInput, Stage, StageMic, StageSource } from '../types'

/** One row of the stage list: a console channel and what is on it, or a mic or source on no channel yet. */
export interface StageRow {
  key: string
  channel: number | null
  live?: LiveInput
  mics: StageMic[]
  /** Sources DI'd straight into the channel. */
  sources: StageSource[]
  /** Who stands at its mics or plays its sources. */
  people: string[]
}

/** Who stands at these mics or plays these sources (or the sources the mics are on), by name. */
function peopleOf(stage: Stage, mics: StageMic[], sources: StageSource[]) {
  const micIds = new Set(mics.map((m) => m.id))
  const sourceIds = new Set([
    ...sources.map((s) => s.id),
    ...mics.flatMap((m) => (m.sourceId ? [m.sourceId] : [])),
  ])
  const ids = stage.performers
    .filter(
      (l) =>
        l.micIds.some((id) => micIds.has(id)) ||
        l.sourceIds.some((id) => sourceIds.has(id)),
    )
    .map((l) => l.performerId)
  return [...new Set(ids)].map(
    (id) => stage.people.find((p) => p.id === id)?.name ?? id,
  )
}

/**
 * The stage as rows, by channel: every channel something is plugged into,
 * then (with the console's live list) its other channels only when asked,
 * then the mics and sources on no channel yet.
 */
export function stageRows(
  stage: Stage,
  live: LiveInput[] | undefined,
  showEmpty: boolean,
): StageRow[] {
  const used = new Set([
    ...stage.mics.flatMap((m) => (m.input ? [m.input.channel] : [])),
    ...stage.sources.flatMap((s) => (s.inputs ?? []).map((i) => i.channel)),
  ])
  const channels = [
    ...new Set([
      ...used,
      ...(showEmpty ? (live ?? []).map((l) => l.channel) : []),
    ]),
  ].sort((a, b) => a - b)
  const rows: StageRow[] = channels.map((channel) => {
    const mics = stage.mics.filter((m) => m.input?.channel === channel)
    const sources = stage.sources.filter((s) =>
      s.inputs?.some((i) => i.channel === channel),
    )
    return {
      key: `ch-${channel}`,
      channel,
      live: live?.find((l) => l.channel === channel),
      mics,
      sources,
      people: peopleOf(stage, mics, sources),
    }
  })
  const reached = new Set(
    stage.mics.flatMap((m) => (m.sourceId ? [m.sourceId] : [])),
  )
  const loose: StageRow[] = [
    ...stage.mics
      .filter((m) => !m.input)
      .map((m) => ({
        key: `mic-${m.id}`,
        channel: null,
        mics: [m],
        sources: [],
        people: peopleOf(stage, [m], []),
      })),
    ...stage.sources
      .filter((s) => !s.inputs?.length && !reached.has(s.id))
      .map((s) => ({
        key: `source-${s.id}`,
        channel: null,
        mics: [],
        sources: [s],
        people: peopleOf(stage, [], [s]),
      })),
  ]
  return [...rows, ...loose]
}
