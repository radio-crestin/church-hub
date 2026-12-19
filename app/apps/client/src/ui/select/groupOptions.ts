import type { SelectOption, SelectValue } from './selectTypes'

export interface SelectGroup<T extends SelectValue> {
  name: string | undefined
  options: SelectOption<T>[]
}

/** Options gathered under their group, in the order each group first appears. */
export function groupOptions<T extends SelectValue>(
  options: readonly SelectOption<T>[],
): SelectGroup<T>[] {
  const groups = new Map<string | undefined, SelectOption<T>[]>()
  for (const option of options) {
    const members = groups.get(option.group) ?? []
    members.push(option)
    groups.set(option.group, members)
  }
  return [...groups].map(([name, members]) => ({ name, options: members }))
}
