import type { MixFields } from './writeFields'

/** Fields under a section's path: `{ thr: -40 }` under `gate` is `{ 'gate/thr': -40 }`. */
export function prefixed(section: string, fields: MixFields): MixFields {
  return Object.fromEntries(
    Object.entries(fields).map(([name, value]) => [
      `${section}/${name}`,
      value,
    ]),
  )
}

/** Group numbers (1-based) as the console's bitmap: DCAs 1 and 3 are 0b101. */
export function toBitmap(groups: number[] | undefined): number | undefined {
  return groups?.reduce((bits, group) => bits | (1 << (group - 1)), 0)
}
