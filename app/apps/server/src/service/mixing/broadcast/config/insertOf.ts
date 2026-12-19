import { type Located, partOf } from './nodeOf'
import { MixingInputError } from '../../console/mixingErrors'
import type { BroadcastConfig, Insert } from '../types'

/** An insert of a node's chain by id; refused (with the chain's ids) when there is none. */
export function insertOf(
  config: BroadcastConfig,
  at: Located,
  id: string,
): { insert: Insert; index: number } {
  const chain = partOf(config, at).inserts
  const index = chain.findIndex((insert) => insert.id === id)
  const insert = chain[index]
  if (insert) return { insert, index }
  const ids = chain.map((i) => i.id).join(', ') || 'none'
  throw new MixingInputError(
    `"${at.name}" has no insert "${id}" (it has: ${ids})`,
  )
}
