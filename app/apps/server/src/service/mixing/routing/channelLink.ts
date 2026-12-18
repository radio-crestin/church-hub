import type { PlanText } from '../planText/planText'

/** A channel something else depends on (the preacher's channel): a picker never takes it unasked. */
export interface ChannelLink {
  channel: number
  why: PlanText
}
