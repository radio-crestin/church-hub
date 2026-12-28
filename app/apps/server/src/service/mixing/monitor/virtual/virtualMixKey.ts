import { PART_KINDS, type PartKind } from './virtualParts'

/** The virtual mixer that plays, as a mix to listen to: all of it, whether or not it goes anywhere. */
export const BROADCAST_MIX = 'broadcast'

export interface VirtualPart {
  kind: PartKind
  name: string
}

/** The key of one part of it: `broadcast:group:Speech`. By name, so it stays the same part when others come or go. */
export const partMixKey = ({ kind, name }: VirtualPart): string =>
  `${BROADCAST_MIX}:${kind}:${name}`

/** The part a key names; null: the whole mix, or a key of the console's. */
export function partOfMixKey(mixKey: string): VirtualPart | null {
  const [mix, kind, ...name] = mixKey.split(':')
  const known = PART_KINDS.find((k) => k === kind)
  return mix === BROADCAST_MIX && known && name.length > 0
    ? { kind: known, name: name.join(':') }
    : null
}
