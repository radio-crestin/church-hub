import { text } from '../../planText/planText'
import type { StripTarget } from '../../types'

export const micLabel = (channel: number) => `Ch ${channel}`

/** A ring-out's mix in words: "Bus 1", "Main LR". */
export const intoLabel = (into: StripTarget) =>
  into.kind === 'main' ? 'Main LR' : `Bus ${into.number}`

/** The same, for the app to say in the person's language. */
export const intoText = (into: StripTarget) =>
  into.kind === 'main'
    ? text('ringout.main')
    : text('ringout.bus', { number: into.number })
