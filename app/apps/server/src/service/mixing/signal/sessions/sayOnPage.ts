import type { MessageTone, SignalMessageKey } from './types'
import { updateSignalSession } from './updateSignalSession'

const ENGLISH: Record<
  SignalMessageKey,
  (v: Record<string, string | number>) => string
> = {
  goTo: (v) => `Go to ${v.label} and press Play.`,
  goToAtMic: (v) =>
    `Go to ${v.label}, press Play, and tap "I'm at the mic" when the phone is at the grille.`,
  listening: () => 'Listening… hold it still.',
  stoppedEarly: () =>
    'That stopped too early. Press Play again and hold it at the mic.',
  noSignal: () =>
    'Nothing is coming in: is the phone playing, is the mic switched on, and does it need phantom power?',
  unsteady: () =>
    "The signal came and went: hold the phone still at the grille, and don't walk while it plays.",
  quiet: () => 'A bit quiet for this mic. Turn the phone up a little.',
  weak: () =>
    'This mic is much quieter than it should be. Check its switches (pad, low cut) and which side it picks up from, then the cable.',
  ok: () => 'Good, that is coming in nicely.',
  okNext: (v) =>
    `Good, that is coming in nicely. You can stop. Next: ${v.next}.`,
  okLast: () =>
    'Good, that is coming in nicely. You can stop: that was the last one.',
  hot: () => 'Loud: move the phone back a little, or turn it down a step.',
  clipping: () =>
    'Too loud, it distorts: turn the phone down a step or move it further away.',
  patching: (v) =>
    `Nothing comes in here, but the channel for ${v.mic} hears it: this mic is plugged in somewhere else.`,
  patchingElsewhere: () =>
    'Nothing comes in here, but another channel hears it: this mic is plugged in somewhere else.',
  outlier: (v) =>
    `This mic is about ${v.db} dB quieter than the other ${v.model} mics: check the mic, then the cable, then the input.`,
  listenDone: () => 'Done, thank you.',
  listenSkipped: () => 'Skipped.',
  listenMissed: () => 'Nobody tapped in time: the sound desk will ask again.',
}

/**
 * One of Church Hub's own messages on the page, shown in the phone's
 * language. Its words name mics, never channels (the page is public); the
 * check's full advice, channels and all, goes back to the agent and the desk.
 */
export function sayOnPage(
  id: string,
  key: SignalMessageKey,
  tone: MessageTone,
  values: Record<string, string | number> = {},
  step?: number,
) {
  return updateSignalSession(id, {
    ...(step !== undefined && { step }),
    message: { text: ENGLISH[key](values), tone, key, values },
  })
}
