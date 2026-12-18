import { consoleParameters } from '../../console/consoleParameters'
import type { ConsoleKind } from '../../types'

const cache = new Map<string, string[]>()

/** The channel fields that move with a re-patched input (strip-relative): mix, groups, preamp (not the USB return), EQ, gate, dynamics. */
export function movingFields(kind: ConsoleKind): string[] {
  const key = kind === 'xair' ? 'xair' : 'x32'
  const known = cache.get(key)
  if (known) return known
  const prefix = '/ch/01/'
  const fields = consoleParameters(kind)
    .filter((p) => p.address.startsWith(prefix))
    .map((p) => p.address.slice(prefix.length))
    .filter(
      (f) =>
        /^(mix|grp|eq|gate|dyn|preamp)\//.test(f) && !/^preamp\/rtn/.test(f),
    )
  cache.set(key, fields)
  return fields
}
