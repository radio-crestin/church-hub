import type { TFunction } from 'i18next'

/** A channel or bus by its place and name: "Ch 13 · Lead Vox", "Bus 1 · Mon Vox", "Ch 20" with no name. */
export function numberedLabel(
  kind: 'channel' | 'bus',
  number: number,
  name: string | undefined,
  t: TFunction,
): string {
  return [t(`mixing:strip.${kind}`, { number }), name]
    .filter(Boolean)
    .join(' · ')
}
