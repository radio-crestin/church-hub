import type { StageLabel } from './types'
import type { Stage } from '../../stage/types'

/**
 * What the room's stage has on each console channel, for proposing an import's tracks by name: the mics wired to it
 * and the source each points at, the sources DI'd straight in, then the performers who sing into those mics or play
 * those sources (`performerName` names them). A channel's mics and sources come before its performers.
 */
export function stageByChannel(
  stage: Stage,
  performerName: (performerId: string) => string | undefined,
): Map<number, StageLabel[]> {
  const byChannel = new Map<number, StageLabel[]>()
  const add = (channel: number, label: StageLabel) => {
    const labels = byChannel.get(channel) ?? []
    if (labels.some((l) => l.kind === label.kind && l.name === label.name)) {
      return
    }
    byChannel.set(channel, [...labels, label])
  }
  const sourceChannels = (sourceId: string) => [
    ...stage.mics
      .filter((m) => m.sourceId === sourceId && m.input)
      .map((m) => m.input?.channel as number),
    ...(stage.sources.find((s) => s.id === sourceId)?.inputs ?? []).map(
      (i) => i.channel,
    ),
  ]
  for (const mic of stage.mics) {
    if (!mic.input) continue
    add(mic.input.channel, { kind: 'mic', name: mic.name })
    const source = stage.sources.find((s) => s.id === mic.sourceId)
    if (source) add(mic.input.channel, { kind: 'source', name: source.name })
  }
  for (const source of stage.sources) {
    for (const input of source.inputs ?? []) {
      add(input.channel, { kind: 'source', name: source.name })
    }
  }
  for (const link of stage.performers) {
    const name = performerName(link.performerId)
    if (!name) continue
    const channels = [
      ...link.micIds.flatMap((id) => {
        const channel = stage.mics.find((m) => m.id === id)?.input?.channel
        return channel === undefined ? [] : [channel]
      }),
      ...link.sourceIds.flatMap(sourceChannels),
    ]
    for (const channel of channels) add(channel, { kind: 'performer', name })
  }
  return byChannel
}
