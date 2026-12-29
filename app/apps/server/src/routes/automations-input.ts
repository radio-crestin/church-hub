import {
  AUTOMATION_TYPES,
  type AutomationType,
  type MixerAutomation,
  type MixerAutomationInput,
  type MixerTrigger,
} from '../service/automations'
import {
  MixingInputError,
  MixingNotFoundError,
  type MixValue,
  parseMixValue,
  writesSetup,
} from '../service/mixing'
import { mixerTag } from '../service/mixing/mixers/consoleTag'
import type { MixerRef } from '../service/mixing/mixers/types'
import { getSongById } from '../service/songs/songs'

type Body = Record<string, unknown>

const MAX_SCENES_OR_SONGS = 50
const MAX_SCENE_NAME = 256
const MAX_VALUES = 2000

export function parseFlag(body: Body, name: string): boolean {
  const flag = body[name]
  if (typeof flag !== 'boolean') {
    throw new MixingInputError(`\`${name}\` must be true or false`)
  }
  return flag
}

export function parseTypes(body: Body): AutomationType[] {
  const { types } = body
  if (
    !Array.isArray(types) ||
    types.length === 0 ||
    !types.every((type) => AUTOMATION_TYPES.includes(type))
  ) {
    throw new MixingInputError(
      `\`types\` lists groups: ${AUTOMATION_TYPES.join(', ')}`,
    )
  }
  return types
}

/** The scenes or songs a trigger waits for, each once. */
function parseList<T>(
  raw: unknown,
  name: string,
  isOne: (one: unknown) => one is T,
): T[] {
  if (
    !Array.isArray(raw) ||
    raw.length === 0 ||
    raw.length > MAX_SCENES_OR_SONGS ||
    !raw.every(isOne)
  ) {
    throw new MixingInputError(
      `\`${name}\` must list 1 to ${MAX_SCENES_OR_SONGS}`,
    )
  }
  return [...new Set(raw)]
}

const isScene = (one: unknown): one is string =>
  typeof one === 'string' && one.trim() !== '' && one.length <= MAX_SCENE_NAME

const isSongId = (one: unknown): one is number =>
  Number.isInteger(one) && (one as number) > 0

/** The trigger; a song must exist, but for one the automation already had (its song was deleted). */
function parseTrigger(raw: unknown, saved: MixerTrigger | null): MixerTrigger {
  const trigger = (raw ?? {}) as Body
  switch (trigger.kind) {
    case 'always':
      return { kind: 'always' }
    case 'scene':
      return {
        kind: 'scene',
        scenes: parseList(trigger.scenes, 'scenes', isScene),
      }
    case 'song': {
      const songIds = parseList(trigger.songIds, 'songIds', isSongId)
      const had = saved?.kind === 'song' ? saved.songIds : []
      const missing = songIds.find(
        (id) => !had.includes(id) && !getSongById(id),
      )
      if (missing) throw new MixingNotFoundError(`No song ${missing}`)
      return { kind: 'song', songIds }
    }
    default:
      throw new MixingInputError('`trigger.kind` is always, scene or song')
  }
}

const isSame = (a: MixerRef | null, b: MixerRef | null) =>
  a?.kind === b?.kind && a?.id === b?.id

/** The console it is for (null: whichever is connected); one Church Hub forgot only where it already was. */
export function parseMixer(
  raw: unknown,
  saved: MixerRef | null = null,
): MixerRef | null {
  if (raw === null || raw === undefined) return null
  const { kind, id } = raw as Body
  if (kind !== 'console' || typeof id !== 'string') {
    throw new MixingInputError('`mixer` is null, or { kind: "console", id }')
  }
  const mixer: MixerRef = { kind, id }
  if (!isSame(mixer, saved) && !mixerTag(kind, id)?.name) {
    throw new MixingNotFoundError('No such mixer')
  }
  return mixer
}

/** The model a WING's numbered setting was chosen for, as the automation was read with it; none when not given. */
function parseSetting(raw: unknown): Pick<MixValue, 'setting'> {
  if (raw === undefined || raw === null) return {}
  const { model, name, unit } = raw as Body
  if (
    typeof model !== 'string' ||
    typeof name !== 'string' ||
    typeof unit !== 'string'
  ) {
    throw new MixingInputError('`setting` is { model, name, unit }')
  }
  return { setting: { model, name, unit } }
}

/** What an automation sets on its mixer: never the mixer's setup (routing, +48V), which only a person writes. */
export function parseValues(body: Body): MixValue[] {
  const { values } = body
  if (
    !Array.isArray(values) ||
    values.length === 0 ||
    values.length > MAX_VALUES
  ) {
    throw new MixingInputError(`\`values\` must list 1 to ${MAX_VALUES}`)
  }
  const parsed = values.map((raw) => ({
    ...parseMixValue(raw),
    ...parseSetting((raw as Body).setting),
  }))
  if (writesSetup(parsed)) {
    throw new MixingInputError(
      'An automation never changes the mixer\u2019s setup (routing, +48V, its own settings)',
    )
  }
  return parsed
}

export function parseMixerAutomation(
  body: Body,
  saved: MixerAutomation | null,
): MixerAutomationInput {
  const { atEnd } = body
  if (atEnd !== 'restore' && atEnd !== 'leave') {
    throw new MixingInputError('`atEnd` is restore or leave')
  }
  return {
    trigger: parseTrigger(body.trigger, saved?.trigger ?? null),
    mixer: parseMixer(body.mixer, saved?.mixer),
    values: parseValues(body),
    atEnd,
    enabled: parseFlag(body, 'enabled'),
  }
}

/** A whole number of the address (`limit`, `before`); undefined when left out. */
export function numberParam(url: URL, name: string): number | undefined {
  const raw = url.searchParams.get(name)
  if (raw === null) return undefined
  if (!/^\d{1,15}$/.test(raw)) {
    throw new MixingInputError(`\`${name}\` is a whole number`)
  }
  return Number(raw)
}
