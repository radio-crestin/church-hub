import { normalizeForSearch } from '~/utils/normalizeForSearch'
import type { SelectItem, SelectValue } from './selectTypes'

/**
 * The next enabled option, after `from`, whose label starts with the typed
 * letters. Typing the same letter again walks the options starting with it.
 */
export function findTypeaheadMatch<T extends SelectValue>(
  items: readonly SelectItem<T>[],
  typed: string,
  from: number,
): number {
  const needle = normalizeForSearch(typed)
  const repeated = needle.length > 1 && new Set(needle).size === 1
  const prefix = repeated ? needle[0] : needle
  const start = repeated || needle.length === 1 ? from + 1 : from
  for (let step = 0; step < items.length; step++) {
    const index = (start + step) % items.length
    const item = items[index]
    if (item.kind !== 'option' || item.option.disabled) continue
    if (normalizeForSearch(item.option.label).startsWith(prefix)) return index
  }
  return -1
}
