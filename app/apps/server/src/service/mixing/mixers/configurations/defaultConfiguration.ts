import { and, eq } from 'drizzle-orm'

import { listVirtualDefaults, upsertVirtualDefault } from './virtualDefaults'
import { getDatabase } from '../../../../db'
import { mixingScenes } from '../../../../db/schema'
import { inConsoleTurn } from '../../changes/consoleTurn'
import {
  type ConsoleScene,
  readConsoleScene,
} from '../../scenes/readConsoleScene'
import { insertScene } from '../../scenes/upsertScene'
import type { MixerConfiguration, MixerRef } from '../types'
import { captureVirtualSettings } from '../virtual/virtualSections'

/** Every mixer's own first configuration: always there, never renamed or deleted. */
export const DEFAULT_CONFIGURATION: MixerConfiguration = {
  id: 0,
  name: 'Default',
  isDefault: true,
  createdAt: 0,
  updatedAt: 0,
}

const isDefaultOf = (consoleId: string) =>
  and(eq(mixingScenes.kind, 'default'), eq(mixingScenes.consoleId, consoleId))

/** The scene a console's default was left as; null when it never left it. */
export function defaultSceneId(consoleId: string): number | null {
  const row = getDatabase()
    .select({ id: mixingScenes.id })
    .from(mixingScenes)
    .where(isDefaultOf(consoleId))
    .get()
  return row?.id ?? null
}

/** The settings the virtual mixer's default was left with; null when it never left it. */
export const defaultVirtualSettings = (mixerId: string) =>
  listVirtualDefaults()[mixerId] ?? null

/**
 * Takes down how a mixer is now as its default configuration, as it leaves
 * it for another one: going back to Default then brings all of it back.
 * `scene`: the console as just read, when the caller has it.
 */
export async function keepDefault(
  mixer: MixerRef,
  scene?: ConsoleScene,
): Promise<void> {
  if (mixer.kind === 'virtual') {
    upsertVirtualDefault(mixer.id, captureVirtualSettings(mixer.id))
    return
  }
  const { lines, family, missing } =
    scene ?? (await inConsoleTurn(readConsoleScene))
  getDatabase().delete(mixingScenes).where(isDefaultOf(mixer.id)).run()
  insertScene({
    kind: 'default',
    origin: 'manual',
    consoleId: mixer.id,
    family,
    name: DEFAULT_CONFIGURATION.name,
    lines,
    missing,
  })
}
