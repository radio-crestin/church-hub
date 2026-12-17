import { getSceneSchema, nodeSection } from '@church-hub/mixer-osc'

import type { SceneFamily, SceneSetup } from './types'

/** The sections of a scene that are the mix's sound: a restore writes them, an import keeps them. */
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
])

/** The node a scene address belongs to: `/ch/01/eq/1/f` → `/ch/01/eq/1`. */
function nodeOf(address: string, family: SceneFamily): string {
  return (
    getSceneSchema(family).locate(address)?.node ??
    address.slice(0, address.lastIndexOf('/'))
  )
}

/**
 * What part of a scene an address is. `sound`: the mix itself, which a
 * restore writes. A setup kind: routing (outputs, input and card patches,
 * a channel's source, USB returns, effect sources), phantom power, or the console's own settings
 * (oscillator, talkback, solo bus, mute groups), which a restore writes only
 * when asked for them by name. Null: the console's state (`/-stat`,
 * `/-prefs`), which is never written.
 */
export function sceneScope(
  address: string,
  family: SceneFamily,
): 'sound' | SceneSetup | null {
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
  if (field === 'source' || field === 'rtnsw') return 'routing'
  return 'sound'
}

/**
 * Whether an imported scene's node is one this family of console has and
 * part of its sound: a file's routing, console settings and state are left
 * out, so an import never brings them to the desk.
 */
export function isSoundNode(node: string, family: SceneFamily): boolean {
  if (!getSceneSchema(family).hasNode(node)) return false
  const { strip, category } = nodeSection(node)
  return !strip.startsWith('-') && SOUND_SECTIONS.has(category)
}
