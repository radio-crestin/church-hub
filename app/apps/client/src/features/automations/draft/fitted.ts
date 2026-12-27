import { actsFor } from './actsFor'
import type { Act, Draft } from './types'

/**
 * The draft after a choice, its parts fitting each other: an act the moment
 * can't have is dropped, the only one it can have is taken, and a
 * presentation waits for one scene.
 */
export function fitted(draft: Draft, mayDo: (act: Act) => boolean): Draft {
  const acts = actsFor(draft).filter(mayDo)
  const act =
    draft.act && acts.includes(draft.act)
      ? draft.act
      : acts.length === 1
        ? (acts[0] ?? null)
        : null
  const scenes =
    act === 'mixer' || act === null ? draft.scenes : draft.scenes.slice(0, 1)
  return { ...draft, act, scenes }
}
