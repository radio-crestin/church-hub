import { normalizeForSearch } from '~/utils/normalizeForSearch'
import { matchesWords } from './matchesWords'
import type { AddItemGroup, AddItemResult } from '../types'

/**
 * The groups, and what each holds, by how well a name fits what is typed: the
 * very name, then one with its words, then what only sounds like it or has it
 * in its text, as many songs do. Those that fit alike keep their order, and
 * the songs always do: it is the one of the songs page's search.
 */
export function byNameTyped(
  typed: string,
  groups: AddItemGroup[],
): AddItemGroup[] {
  const name = normalizeForSearch(typed)
  const isCalled = ({ title }: AddItemResult) =>
    normalizeForSearch(title) === name
  const distance = (result: AddItemResult) => {
    if (isCalled(result)) return 0
    return matchesWords(typed, `${result.title} ${result.detail}`) ? 1 : 2
  }
  const nearest = ({ results }: AddItemGroup) =>
    Math.min(...results.map(distance))

  return groups
    .map((group) => ({
      ...group,
      results:
        group.id === 'songs'
          ? group.results
          : [
              ...group.results.filter(isCalled),
              ...group.results.filter((result) => !isCalled(result)),
            ],
    }))
    .sort((a, b) => nearest(a) - nearest(b))
}
