import { VOCAL_ROLE } from './vocalRoles'
import { findPerformer } from '../../performers'
import {
  type Stage,
  type StageMic,
  type StageSource,
  singerOn,
} from '../../stage'
import type { SceneRead } from '../mixer/sceneReader'
import { textOf } from '../mixer/sceneReader'
import { guessRole } from '../planner/guessRole'
import { channelStrip } from '../planner/stripPaths'
import type { ConsoleInput } from '../types'

/** The channel name: the mic's own when its source has several mics on channels (Kick In / Kick Out), else the source's. */
function micName(stage: Stage, mic: StageMic, src?: StageSource): string {
  if (!src) return mic.name
  const siblings = stage.mics.filter((m) => m.sourceId === src.id && m.input)
  if (siblings.length > 1) return mic.name
  return src.kind === 'vocalist' ? `${src.name} Vox` : src.name
}

function input(
  name: string,
  channel: number,
  src: StageSource | undefined,
  micId?: string,
): ConsoleInput {
  const byName = guessRole(name, src?.kind)
  const role =
    byName === 'other' && src ? guessRole(src.name, src.kind) : byName
  return {
    name,
    channel,
    role,
    ...(src?.kind === 'vocalist' && { performer: src.name }),
    ...(micId && { micId }),
    ...(src && !micId && { sourceId: src.id }),
  }
}

/** A mic's usual singer names its channel ("Ana Vox") and its performer; their role makes it a lead, backing or speech channel. */
function withSinger(
  stage: Stage,
  made: ConsoleInput,
  micId: string,
): ConsoleInput {
  const performerId = singerOn(stage, micId)
  const singer = performerId ? findPerformer(performerId) : null
  if (!singer) return made
  const role = VOCAL_ROLE[singer.role]
  return {
    ...made,
    performer: singer.name,
    ...(role && { role, name: `${singer.name} Vox` }),
  }
}

/**
 * The planner's inputs: one per stage mic and DI'd source on a channel, then
 * every other channel that has a name on the console. Church Hub's stage has
 * no room width yet, so no input gets a stage pan from its position.
 */
export function inputsFromStage(
  stage: Stage,
  read: SceneRead,
  channels: number,
): ConsoleInput[] {
  const inputs = new Map<number, ConsoleInput>()
  const add = (made: ConsoleInput) => {
    if (made.channel <= channels && !inputs.has(made.channel))
      inputs.set(made.channel, made)
  }
  const source = (id?: string) => stage.sources.find((s) => s.id === id)
  for (const mic of stage.mics) {
    if (!mic.input) continue
    const src = source(mic.sourceId)
    add(
      withSinger(
        stage,
        input(micName(stage, mic, src), mic.input.channel, src, mic.id),
        mic.id,
      ),
    )
  }
  for (const src of stage.sources) {
    const suffix = src.kind === 'di-box' || src.kind === 'playback' ? '' : ' DI'
    for (const ref of src.inputs ?? [])
      add(input(`${src.name}${suffix}`, ref.channel, src))
  }
  for (let ch = 1; ch <= channels; ch++) {
    const name = textOf(read(`/${channelStrip(ch)}/config/name`))
    if (name) add({ name, channel: ch })
  }
  return [...inputs.values()].sort((a, b) => a.channel - b.channel)
}
