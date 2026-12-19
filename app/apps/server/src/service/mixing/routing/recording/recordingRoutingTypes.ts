import type { MissingInputs } from './types'
import type { PlanText } from '../../planText/planText'
import type { RoutingChange, RoutingSnapshot } from '../types'
import type { UsbRoutingReport } from '../usbRoutingReport'

export interface RecordingRoutingOptions {
  /** USB channels the computer's sound card records. */
  carried: number
  /** Why fewer than all of them are carried, when they are. */
  carriedWhy?: PlanText
  /** Only these inputs (X Air 17-18 the aux return, or with `source` sockets In 1-16 and Aux in L/R; X32 by blocks of 8). */
  chosen?: number[]
  source: 'channels' | 'sockets'
  /** ask: decided changes are made, undecided ones come back as needsRouting; apply: make `approve` (default the suggested ones); keep: change nothing. */
  routing: 'ask' | 'apply' | 'keep'
  /** X Air with routing "apply": the suggestion ids to make. */
  approve?: string[]
  /** X Air: remember the choice for the console (default true). */
  remember?: boolean
}

export interface RecordingRoutingPlan {
  /** Set when routing is "ask" and something is left to decide: the report usb_routing_get gives, nothing else is planned. */
  needsRouting?: UsbRoutingReport
  /** The routing as read, before any change: what the recording saves. */
  before: RoutingSnapshot
  /** One per recorded USB channel, once `changes` are made. */
  tracks: Array<{
    usb: number
    input: string
    channels: number[]
    name: string
  }>
  /** What to write on the console before recording (applyRoutingWithRestore). */
  changes: RoutingChange[]
  missing: MissingInputs | null
  notes: PlanText[]
}
