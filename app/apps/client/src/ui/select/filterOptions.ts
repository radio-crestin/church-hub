import { normalizeForSearch } from '~/utils/normalizeForSearch'
import type { SelectOption, SelectValue } from './selectTypes'

/**
 * The options whose label, description or hint holds the query, ignoring case and
 * diacritics: „sfant” finds „Sfânt”, and „s” finds both ș and the legacy ş.
 */
export function filterOptions<T extends SelectValue>(
  options: readonly SelectOption<T>[],
  query: string,
): readonly SelectOption<T>[] {
  const needle = normalizeForSearch(query.trim())
  if (!needle) return options
  return options.filter((option) =>
    normalizeForSearch(
      `${option.label} ${option.description ?? ''} ${option.hint ?? ''}`,
    ).includes(needle),
  )
}
