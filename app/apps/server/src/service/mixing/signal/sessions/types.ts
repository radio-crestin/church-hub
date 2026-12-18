import type { MicResult } from '../levels/compareMics'
import type { SignalKind, SignalSpec } from '../testSignal/signalKinds'

/** One mic the person with the phone walks to. */
export interface SignalStep {
  /** What they walk to, as the band calls it: "Vocal Iosif". */
  label: string
  /** "SM58 on channel 1". */
  detail?: string
  /** The agent's own instruction; the page shows Church Hub's when there is none. */
  instruction?: string
  /** The mixer channel listened to (never sent to the phone). */
  channel?: number
  micId?: string
  /** The mic's model ("SM58"): mics of one model are compared with each other. */
  model?: string
  /** How far from the grille to hold the phone, cm. */
  distanceCm?: number
}

export type MessageTone = 'info' | 'ok' | 'warn'

/** Church Hub's own words to the person at the phone, which the page shows in its language. */
export type SignalMessageKey =
  | 'goTo'
  | 'goToAtMic'
  | 'listening'
  | 'stoppedEarly'
  | 'noSignal'
  | 'unsteady'
  | 'quiet'
  | 'weak'
  | 'ok'
  | 'okNext'
  | 'okLast'
  | 'hot'
  | 'clipping'
  | 'patching'
  | 'outlier'

/**
 * The latest word to the person holding the phone: an agent's own text, or
 * one of Church Hub's (`key` with its `values`), whose English is in `text`.
 */
export interface SignalMessage {
  text: string
  tone: MessageTone
  at: string
  key?: SignalMessageKey
  values?: Record<string, string | number>
}

/**
 * A one-button prompt ("Clap for 8 s after tapping Start"): the tap's own
 * time is what a timed test's window is cut from. Its id changes with every
 * prompt, so a stale tap never counts.
 */
export interface SignalPrompt {
  id: string
  text: string
  /** The single button's label: "Start". */
  button: string
  /** Counted down on the page after the tap. */
  countdownS?: number
  /** How long the page then says it records. */
  seconds?: number
  atMs: number
}

export interface SignalSession {
  /** 96 random bits: the page's only key, like an invite link. */
  id: string
  title: string
  signal: SignalSpec
  steps: SignalStep[]
  /** The step the phone shows, 0-based. */
  step: number
  status: 'active' | 'done' | 'cancelled'
  message?: SignalMessage
  prompt?: SignalPrompt
  /** Every mic checked, for the comparison table. */
  results: MicResult[]
  /** Offer "Play a file from this phone" too. */
  allowOwnFile: boolean
  createdAt: string
  updatedAt: string
  expiresAtMs: number
}

/** What the phone did last. at-mic: the user is in place (listening starts there); tapped/skipped answer a prompt. */
export const PHONE_ACTIONS = [
  'playing',
  'stopped',
  'ended',
  'at-mic',
  'tapped',
  'skipped',
] as const

export type PhoneAction = (typeof PHONE_ACTIONS)[number]

export interface PhoneState {
  state: PhoneAction
  step: number
  source: 'signal' | 'own-file'
  fileName?: string
  /** The prompt a tap or skip answers. */
  promptId?: string
  atMs: number
}

/** What the phone's page gets: what to show, never the channels. */
export interface SignalPageView {
  title: string
  signal: { kind: SignalKind }
  steps: Array<Pick<SignalStep, 'label' | 'detail' | 'instruction'>>
  step: number
  status: SignalSession['status']
  message: SignalMessage | null
  prompt: SignalPrompt | null
  allowOwnFile: boolean
  phone: PhoneState | null
  /** Seconds the page has before it expires. */
  expiresInS: number
}

/** Pushed to the page (and to the app's line-check panel) as the session goes. */
export type SignalEvent =
  | { type: 'state'; view: SignalPageView }
  /** The mic's channel as the console hears it now, dBFS, while it is listened to. */
  | { type: 'level'; db: number }
