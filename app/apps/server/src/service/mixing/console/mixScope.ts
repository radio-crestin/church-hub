import { getSceneSchema, nodeSection } from '@church-hub/mixer-osc'

import type { SceneFamily, SceneSetup } from '../scenes/types'

/** What part of the mix an address is: its sound, a kind of setup, or (null) the console's own state. */
export type MixScope = 'sound' | SceneSetup

/** The sections of a scene that are the mix's sound, setup fields within them aside. */
const SOUND_SECTIONS = new Set([
  'input',
  'gate',
  'dynamics',
  'eq',
  'insert',
  'mix',
  'sends',
  'groups',
  'automix',
  'fx',
  'geq',
  'config',
  // A WING's EQ before the sends, and its tone filter.
  'peq',
  'tool',
])

/**
 * Fields that patch rather than sound, in any section: a channel's input
 * (X32 `config/source`, X Air `config/insrc`), a USB return and its switch
 * (`rtnsrc`, `rtnsw`), a gate's or compressor's key input (`keysrc`).
 */
const ROUTING_FIELDS = new Set([
  'source',
  'insrc',
  'rtnsrc',
  'rtnsw',
  'keysrc',
  // A WING's: its source and the other it can play, and whether a source is stereo.
  'srcgrp',
  'srcin',
  'altgrp',
  'altin',
  'altsrc',
  'srcmode',
])

/** The node an address belongs to: `/ch/01/eq/1/f` → `/ch/01/eq/1`. */
function nodeOf(address: string, family: SceneFamily): string {
  return (
    getSceneSchema(family).locate(address)?.node ??
    address.slice(0, address.lastIndexOf('/'))
  )
}

/**
 * The one rule for what an address is, which the change log, a restore,
 * Back to and an import all follow. `sound`: the mix itself, which a
 * restore and Back to write. A setup kind: routing (outputs, a channel's
 * input, USB returns, key inputs, an insert's effect slot), phantom power,
 * or the console's own settings (oscillator, talkback, solo bus, mute
 * groups): logged, but written back only when asked for by name. Null: the
 * console's state (`/-stat`, `/-prefs`) and what isn't part of a mix, never
 * logged or written.
 */
export function mixScope(
  address: string,
  family: SceneFamily,
): MixScope | null {
  if (address.startsWith('/-')) return null
  const node = nodeOf(address, family)
  const { strip, category } = nodeSection(node)
  if (strip.startsWith('-')) return null
  if (
    category === 'routing' ||
    category === 'source' ||
    node.startsWith('/config/routing/')
  ) {
    return 'routing'
  }
  if (category === 'console') return 'console'
  if (!SOUND_SECTIONS.has(category)) return null
  const field = address.slice(node.length + 1)
  if (field === 'phantom') return 'phantom'
  if (ROUTING_FIELDS.has(field)) return 'routing'
  if (category === 'insert' && (field === 'sel' || field === 'fxslot'))
    return 'routing'
  return 'sound'
}

/**
 * Whether an imported scene's node is one this family of console has and
 * holds sound: a file's routing, console settings and state are left out,
 * so an import never brings them to the desk. A node with setup fields
 * among its sound (a channel's `config`) is kept; restore holds those fields.
 */
export function isSoundNode(node: string, family: SceneFamily): boolean {
  if (!getSceneSchema(family).hasNode(node)) return false
  const { strip, category } = nodeSection(node)
  return !strip.startsWith('-') && SOUND_SECTIONS.has(category)
}
