import type { Draft } from './draft'
import { returnInUse, returnLabel } from './returnInUse'

/**
 * The strips outside the inputs the setup writes nothing to, with what they
 * carry: the channels the user uses for something else, and the X Air aux
 * return when it is in use ("Aux return "Tracks": plays USB 1-2, kept").
 */
export function keptStrips(draft: Draft): string[] {
  const channels = [...draft.occupied.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([channel, why]) => `Ch ${channel}: ${why}, kept`)
  const returns = (draft.now?.returns ?? [])
    .filter((r) => r.strip === 'rtn/aux')
    .flatMap((r) => {
      const use = returnInUse(r).filter((u) => !u.startsWith('named'))
      if (!r.name && use.length === 0) return []
      return [
        `${returnLabel(r.strip)}${r.name ? ` "${r.name}"` : ''}: ${use.length ? use.join(', ') : 'named'}, kept`,
      ]
    })
  return [...channels, ...returns]
}
