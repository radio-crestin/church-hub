import { connectedSession } from './consoleConnection'
import { consoleParameters } from './consoleParameters'
import { knownValue } from './knownValue'
import { MixingInputError } from './mixingErrors'
import { fromConsoleValue } from './paramValue'
import { readKeepingChanges } from './readKeepingChanges'
import { readConsoleValues } from './readStripValues'
import type { MixParamInfo } from './readTargetParams'
import { mixingLogger } from '../logger'

/** A section is an address prefix without its slash: `routing`, `config/mute`, `-prefs`, `-snap`. */
const SECTION = /^-?[a-z0-9]+(?:\/[a-z0-9-]+)*$/i

/**
 * The console's own parameters under these sections (routing, links, mute
 * groups, preferences, snapshot slots), with what the console has now, as
 * `console` targets whose parameter is the address. Values already reported
 * are known; the scene's are read in one scene read, the mixer-wide
 * leaves (`/-prefs`, `/-snap`, `/-stat`) one query each.
 */
export async function readConsoleSection(
  sections: string[],
): Promise<MixParamInfo[]> {
  if (sections.length === 0 || !sections.every((s) => SECTION.test(s))) {
    throw new MixingInputError(
      '`section` is an address prefix: routing, config/mute, -prefs',
    )
  }
  const session = connectedSession()
  const kind = session.address.kind
  const prefixes = sections.map((section) => `/${section}`)
  const params = consoleParameters(kind).filter((p) =>
    prefixes.some(
      (prefix) => p.address === prefix || p.address.startsWith(`${prefix}/`),
    ),
  )
  const missing = params
    .map((p) => p.address)
    .filter((address) => !session.values.has(address))
  const read = await readKeepingChanges(session, () =>
    readConsoleValues(session.driver, kind, missing),
  )
  for (const [address, value] of read) session.values.set(address, value)
  // Not in a scene: the mixer-wide leaves, asked one by one.
  for (const address of missing.filter((a) => !read.has(a))) {
    const answer = await session.driver
      .getParameter(address)
      .catch((error: unknown) => {
        mixingLogger.debug('The console did not answer', { address, error })
        return null
      })
    if (answer) session.values.set(address, answer.value)
  }
  return params.map((meta) => {
    const raw = knownValue(session, meta.address)
    return {
      target: { kind: 'console' },
      param: meta.address,
      address: meta.address,
      description: meta.description,
      type: meta.type,
      unit: meta.unit ?? null,
      readonly: meta.readonly ?? false,
      value: raw === undefined ? null : fromConsoleValue(meta, raw),
    }
  })
}
