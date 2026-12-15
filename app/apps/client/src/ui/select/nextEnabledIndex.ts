import type { SelectItem, SelectValue } from './selectTypes'

function isEnabled<T extends SelectValue>(item: SelectItem<T>) {
  return item.kind === 'create' || !item.option.disabled
}

/**
 * The enabled row `step` rows away from `from` (negative goes up), stopping
 * at the ends rather than wrapping, like a native list. -1 when none is.
 */
export function nextEnabledIndex<T extends SelectValue>(
  items: readonly SelectItem<T>[],
  from: number,
  step: number,
): number {
  const direction = Math.sign(step) || 1
  let target = Math.min(Math.max(from + step, 0), items.length - 1)
  while (target >= 0 && target < items.length && !isEnabled(items[target])) {
    target += direction
  }
  if (target >= 0 && target < items.length) return target
  // Ran off the end past disabled rows: settle on the last enabled one.
  for (let index = items.length - 1; index >= 0; index--) {
    const probe = direction > 0 ? index : items.length - 1 - index
    if (isEnabled(items[probe])) return probe
  }
  return -1
}
