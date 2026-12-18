import { channelGainDb, channelTrimDb } from './levels/channelGain'
import { compareMics, type MicResult } from './levels/compareMics'
import { isWeak, judgeInput } from './levels/judgeInput'
import { listenToInputs } from './levels/listenToInputs'
import {
  type Attempt,
  distortionWarning,
  PHONE_SPEAKER_NOTE,
  PHONE_VOLUME_NOTE,
} from './levels/phoneLevels'
import { type SimulatedPhone, simulatedLevels } from './levels/simulatedLevels'
import type { ChannelLevels, InputCheck } from './levels/types'
import { getSignalSession } from './sessions/getSignalSession'
import { reportPhoneState } from './sessions/reportPhoneState'
import { signalPageUrls } from './sessions/signalPageUrls'
import {
  beginSignalCheck,
  endSignalCheck,
  findPhoneState,
  pushSignalLevel,
} from './sessions/signalSessionStore'
import type {
  MessageTone,
  SignalMessageKey,
  SignalSession,
} from './sessions/types'
import { updateSignalSession } from './sessions/updateSignalSession'
import { waitForPhone } from './sessions/waitForPhone'
import { MixingInputError } from '../console/mixingErrors'
import { findMicProfile } from '../equipment/findMicProfile'

export interface PhoneMicCheck {
  sessionId: string
  /** 1-based; default the current step. */
  step?: number
  channel?: number
  seconds: number
  waitSeconds: number
  until: 'ok' | 'once'
  maxSeconds: number
  startOn: 'play' | 'at-mic'
  gainDb?: number
  trimDb?: number
  simulate?: SimulatedPhone
}

/**
 * One mic of the phone line check: puts "go to <mic>" on the page, waits for
 * the phone, listens on the mic's channel in short windows while the person
 * moves (until the level is good, stops changing, or time is up), and writes
 * the advice on the page. Every check is kept, so mics of one model are
 * compared with each other.
 *
 * One check runs on a session at a time. It stops at once when the caller
 * gives up (`abort`) or the page ends or expires, and then writes nothing.
 */
export async function checkPhoneMic(
  input: PhoneMicCheck,
  callerAbort?: AbortSignal,
) {
  const session = getSignalSession(input.sessionId)
  if (session.status !== 'active')
    throw new MixingInputError(`This signal page is ${session.status}`)
  const check = beginSignalCheck(input.sessionId)
  const abort = callerAbort
    ? AbortSignal.any([callerAbort, check.signal])
    : check.signal
  try {
    return await runCheck(input, session, abort)
  } finally {
    endSignalCheck(input.sessionId, check)
  }
}

async function runCheck(
  input: PhoneMicCheck,
  started: SignalSession,
  abort: AbortSignal,
) {
  const { sessionId, until, simulate } = input
  let session = started
  const index = input.step !== undefined ? input.step - 1 : session.step
  const current = session.steps[index]
  if (!current)
    throw new MixingInputError(
      `There is no step ${index + 1} (${session.steps.length} steps)`,
    )
  const channel = input.channel ?? current.channel
  const cancelled = () => ({
    step: index + 1,
    label: current.label,
    cancelled: true,
    reason: 'The check was cancelled, or the page ended: nothing was written.',
  })
  if (!channel)
    throw new MixingInputError(
      `Which channel is "${current.label}" on? Pass channel.`,
    )
  const sinceMs = Date.now()
  const atMic = input.startOn === 'at-mic'
  session = say(
    sessionId,
    atMic ? 'goToAtMic' : 'goTo',
    'info',
    {
      label: current.label,
    },
    index,
  )
  if (simulate) actAsPhone(sessionId, index, atMic)

  const waited = await waitForPhone(
    sessionId,
    index,
    [atMic ? 'at-mic' : 'playing'],
    { sinceMs, timeoutMs: input.waitSeconds * 1000, signal: abort },
  )
  if (waited.kind === 'aborted' || abort.aborted) return cancelled()
  if (waited.kind !== 'acted') {
    return {
      step: index + 1,
      label: current.label,
      played: false,
      reason:
        waited.kind === 'timeout'
          ? `Nobody ${atMic ? 'tapped "I\'m at the mic"' : 'pressed Play'} within ${input.waitSeconds} s`
          : 'Cancelled',
      urls: signalPageUrls(sessionId),
    }
  }

  const mic = (current.model && findMicProfile(current.model)) || undefined
  const gainDb =
    input.gainDb ?? (simulate ? undefined : await channelGainDb(channel))
  const trimDb =
    input.trimDb ?? (simulate ? undefined : await channelTrimDb(channel))
  const deadline = Date.now() + input.maxSeconds * 1000
  const attempts: Array<Attempt & { verdict: InputCheck['verdict'] }> = []
  let check: InputCheck | undefined
  let stopped = false

  for (let round = 0; ; round++) {
    if (abort.aborted) return cancelled()
    say(sessionId, 'listening', 'info')
    const levels: ChannelLevels[] = simulate
      ? await simulatedLevels(
          channel,
          simulate,
          input.seconds,
          round,
          (db) => pushSignalLevel(sessionId, db),
          abort,
        )
      : await listenToInputs(`signal:${sessionId}`, input.seconds * 1000, {
          signal: abort,
          onLevel: (frame) => {
            const db = frame.get(channel)
            if (db !== undefined) pushSignalLevel(sessionId, db)
          },
        })
    if (abort.aborted) return cancelled()
    // A window the phone stopped playing in doesn't count: the user walked away or hit Stop.
    if (simulate?.stopAfterWindows === round + 1)
      reportPhoneState(sessionId, {
        state: 'stopped',
        step: index,
        source: 'signal',
      })
    const phone = findPhoneState(sessionId)
    if (phone?.state === 'stopped' && phone.step === index) {
      stopped = true
      break
    }
    const target = levels.find((l) => l.channel === channel) ?? {
      channel,
      peakDbfs: -90,
      averageDbfs: -90,
    }
    check = judgeInput(target, levels, { mic, gainDb, trimDb })
    attempts.push({
      activeDbfs: check.level.activeDbfs,
      peakDbfs: check.level.peakDbfs,
      verdict: check.verdict,
    })
    const good = check.verdict === 'ok' && check.louderOn === undefined
    const [previous, latest] = attempts.slice(-2)
    const settled =
      attempts.length >= 3 &&
      previous !== undefined &&
      latest !== undefined &&
      Math.abs(latest.activeDbfs - previous.activeDbfs) < 1
    if (until === 'once' || good || settled || Date.now() >= deadline) break
    sayCheck(sessionId, check, 'warn', session)
  }

  if (abort.aborted) return cancelled()

  // Stopped in the very first window: nothing to judge, and guessing from half a window is worse.
  if (!check) {
    say(sessionId, 'stoppedEarly', 'warn')
    return {
      step: index + 1,
      label: current.label,
      played: true,
      phone: waited.phone,
      reason:
        'The phone stopped playing before a full window was heard: nothing was judged. Call this again.',
    }
  }

  const result: MicResult = {
    step: index + 1,
    label: current.label,
    channel,
    ...(current.micId && { micId: current.micId }),
    ...(current.model && { model: current.model }),
    ...(gainDb !== undefined && { gainDb }),
    ...(trimDb ? { trimDb } : {}),
    activeDbfs: check.level.activeDbfs,
    peakDbfs: check.level.peakDbfs,
    verdict: check.verdict,
    signal: session.signal.kind,
    ...(current.distanceCm !== undefined && { distanceCm: current.distanceCm }),
    at: new Date().toISOString(),
  }
  session = updateSignalSession(sessionId, { addResult: result })
  const mine = compareMics(session.results).find((r) => r.step === result.step)
  if (mine?.outlier) {
    check.outlier = {
      belowMedianDb: mine.outlier.belowMedianDb,
      model: mine.outlier.model,
      comparedWith: mine.outlier.comparedWith,
    }
    check.advice = mine.outlier.advice
  }

  const fine =
    check.verdict === 'ok' && check.louderOn === undefined && !check.outlier
  const next = session.steps[index + 1]
  if (fine) {
    say(
      sessionId,
      next ? 'okNext' : 'okLast',
      'ok',
      next ? { next: next.label } : {},
    )
  } else sayCheck(sessionId, check, 'warn', session)

  const distorting = distortionWarning(attempts)
  return {
    step: index + 1,
    label: current.label,
    played: true,
    phone: waited.phone,
    listenedFrom: atMic ? 'the "I\'m at the mic" tap' : 'Play',
    check,
    ...((attempts.length > 1 || stopped) && { attempts }),
    ...(stopped && {
      note: 'The phone stopped playing during a window: that window was dropped. The level is the last complete window.',
    }),
    ...(distorting && { phoneDistorting: distorting }),
    ...(mine?.normalisedDbfs !== undefined && {
      normalisedDbfs: mine.normalisedDbfs,
      ...(mine.deviationDb !== undefined && {
        versusModelMedianDb: mine.deviationDb,
      }),
    }),
    phoneVolume: PHONE_VOLUME_NOTE,
    phoneSpeaker: PHONE_SPEAKER_NOTE,
    ...(simulate && { simulated: true }),
  }
}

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
}

/**
 * One of Church Hub's own messages on the page, shown in the phone's
 * language. Its words name mics, never channels (the page is public); the
 * check's full advice, channels and all, goes back to the agent and the desk.
 */
function say(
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

/** The check's verdict on the page, in the page's own short words. */
function sayCheck(
  id: string,
  check: InputCheck,
  tone: MessageTone,
  session: SignalSession,
) {
  const louderMic =
    check.louderOn !== undefined &&
    session.steps.find((step) => step.channel === check.louderOn)?.label
  const [key, values]: [SignalMessageKey, Record<string, string | number>] =
    check.louderOn !== undefined
      ? louderMic
        ? ['patching', { mic: louderMic }]
        : ['patchingElsewhere', {}]
      : check.outlier
        ? [
            'outlier',
            { db: check.outlier.belowMedianDb, model: check.outlier.model },
          ]
        : check.verdict === 'no-signal'
          ? ['noSignal', {}]
          : check.verdict === 'unsteady'
            ? ['unsteady', {}]
            : check.verdict === 'low' || check.verdict === 'too-low'
              ? [isWeak(check) ? 'weak' : 'quiet', {}]
              : check.verdict === 'hot'
                ? ['hot', {}]
                : check.verdict === 'clipping'
                  ? ['clipping', {}]
                  : ['ok', {}]
  say(id, key, tone, values)
}

/** A dry run: a simulated phone presses Play (and says it is at the mic) shortly after the check starts. */
function actAsPhone(id: string, step: number, atMic: boolean) {
  setTimeout(
    () => reportPhoneState(id, { state: 'playing', step, source: 'signal' }),
    400,
  )
  if (atMic)
    setTimeout(
      () => reportPhoneState(id, { state: 'at-mic', step, source: 'signal' }),
      900,
    )
}
