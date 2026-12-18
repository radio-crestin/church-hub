import type { planRecordingRouting } from '../../routing/planRecordingRouting'
import type { diskSpace } from '../diskSpace'
import type { Recording } from '../types'

export interface StartRecordingInput {
  name?: string
  routing: 'ask' | 'apply' | 'keep'
  audioDevice?: string
  channels?: number[]
  source: 'channels' | 'sockets'
  approve?: string[]
  remember: boolean
}

type Planned = Awaited<ReturnType<typeof planRecordingRouting>>

export type StartRecordingResult =
  | { needsRouting: NonNullable<Planned['needsRouting']> }
  | {
      recording: Recording
      notes: string[]
      disk: ReturnType<typeof diskSpace>
    }
