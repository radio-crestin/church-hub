import type { CSSProperties } from 'react'

/** A point as a share of its box, for the tour's pointers (--x, --y). */
export const pointAt = ({ x, y }: { x: number; y: number }) =>
  ({ '--x': `${x * 100}%`, '--y': `${y * 100}%` }) as CSSProperties
