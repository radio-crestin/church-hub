/** What the phone test-signal page shows (the server's SignalPageView). */
export type SignalKind =
  | 'pink-noise'
  | 'sweep'
  | 'tone'
  | 'voice'
  | 'voice-synthetic'

export type MessageTone = 'info' | 'ok' | 'warn'

export interface SignalMessage {
  text: string
  tone: MessageTone
  at: string
  /** Church Hub's own message, shown in this phone's language; absent for an agent's words. */
  key?: string
  values?: Record<string, string | number>
}

export type PhoneAction =
  | 'playing'
  | 'stopped'
  | 'ended'
  | 'at-mic'
  | 'tapped'
  | 'skipped'

/** A one-button prompt from the sound desk: listening starts at the tap, after the countdown. */
export interface SignalPrompt {
  text: string
  button?: string
  countdownS?: number
  seconds: number
}

export interface PhoneState {
  state: PhoneAction
  step: number
  source: 'signal' | 'own-file'
  fileName?: string
  atMs: number
}

export interface SignalPageView {
  title: string
  signal: { kind: SignalKind }
  steps: Array<{ label: string; detail?: string; instruction?: string }>
  step: number
  status: 'active' | 'done' | 'cancelled'
  message: SignalMessage | null
  prompt: SignalPrompt | null
  allowOwnFile: boolean
  phone: PhoneState | null
  expiresInS: number
}

/** A line check as the Mixing page lists it (app_signal_sessions). */
export interface SignalSessionSummary {
  id: string
  title: string
  status: SignalPageView['status']
  signal: SignalKind
  step: number
  steps: Array<{
    label: string
    detail?: string
    channel?: number
    model?: string
  }>
  message: SignalMessage | null
  urls: string[]
  mics: MicRow[]
  createdAt: string
  expiresAtMs: number
}

export type InputVerdict =
  | 'no-signal'
  | 'too-low'
  | 'low'
  | 'ok'
  | 'hot'
  | 'clipping'
  | 'unsteady'

export interface MicRow {
  step: number
  label: string
  channel: number
  model?: string
  gainDb?: number
  activeDbfs: number
  normalisedDbfs?: number
  deviationDb?: number
  verdict: InputVerdict
  outlier?: string
}
