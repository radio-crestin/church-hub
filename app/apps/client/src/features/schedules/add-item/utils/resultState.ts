import type { AddItemGroup, AddItemMatch, AddItemResult } from '../types'

/** The result so many arrows down from the first, going round. */
export function resultAt(
  groups: AddItemGroup[],
  steps: number,
): AddItemResult | undefined {
  const results = groups.flatMap((group) => group.results)
  const { length } = results
  return results[((steps % length) + length) % length]
}

/** A web address still being looked up. */
export const isBeingTried = (result: AddItemResult | undefined) =>
  !!result && 'isTrying' in result && !!result.isTrying

/** One to look at first: a web address with something wrong. */
const hasProblem = (match: AddItemMatch) =>
  !!match.problem && match.problem !== 'no_app'

/** Whether an Enter pressed before it was found may take it, unseen. */
export const canTakeUnseen = (result: AddItemResult) =>
  'opens' in result || !hasProblem(result)
