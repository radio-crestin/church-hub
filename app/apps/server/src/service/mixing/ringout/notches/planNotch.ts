import { NOTCH_DEFAULTS, type Notch, type NotchOptions } from './types'

/** A ring this close to a notch (octaves) is the same one: deepen it instead of taking another band. */
const SAME_RING_OCTAVES = 1 / 10

/** The notch for a ring at `hz`: the one already there deepened, or a new one. */
export function planNotch(
  hz: number,
  existing: Notch[],
  options: Partial<NotchOptions> = {},
): { notch: Notch; deepened: boolean } {
  const o = { ...NOTCH_DEFAULTS, ...options }
  const near = existing.find(
    (n) => Math.abs(Math.log2(n.hz / hz)) <= SAME_RING_OCTAVES,
  )
  if (near) {
    return {
      notch: {
        ...near,
        gainDb: Math.max(o.maxDepthDb, near.gainDb + o.deepenDb),
      },
      deepened: true,
    }
  }
  return {
    notch: { hz: Math.round(hz), gainDb: o.firstDepthDb, q: o.q },
    deepened: false,
  }
}
