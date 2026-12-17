import { normalizeForSearch } from '~/utils/normalizeForSearch'
import { filterOptions } from './filterOptions'
import { groupOptions } from './groupOptions'
import type { SelectItem, SelectOption, SelectValue } from './selectTypes'

/**
 * The rows of the open list, in the order they show: the matching options
 * under their groups, then "Create “…”" when offered and no label matches
 * the query exactly.
 */
export function buildItems<T extends SelectValue>(
  options: readonly SelectOption<T>[],
  query: string,
  canCreate: boolean,
): SelectItem<T>[] {
  const matches = groupOptions(filterOptions(options, query)).flatMap(
    (group) => group.options,
  )
  const items: SelectItem<T>[] = matches.map((option) => ({
    kind: 'option',
    option,
  }))
  const name = query.trim()
  const folded = normalizeForSearch(name)
  const exists = options.some(
    (option) => normalizeForSearch(option.label) === folded,
  )
  if (canCreate && name && !exists) items.push({ kind: 'create', name })
  return items
}
