import { z } from 'zod'

import { signalArg, stepArg } from './signalInputs'
import { defineTool } from '../../mcp/defineTool'
import {
  PHONE_REFERENCE,
  PHONE_SPEAKER_NOTE,
  PHONE_VOLUME_NOTE,
} from '../../signal/levels/phoneLevels'
import { createSignalSession } from '../../signal/sessions/createSignalSession'
import {
  signalPagePath,
  signalPageUrls,
} from '../../signal/sessions/signalPageUrls'
import type { SignalStep } from '../../signal/sessions/types'
import { describeSignal } from '../../signal/testSignal/describeSignal'

export const signalPhoneStartTool = defineTool({
  name: 'signal_phone_start',
  description:
    "Make a test-signal page for the user's phone: a big Play button that plays a sweep, pink noise or a voice sample on the phone (or a file from the phone itself), one step per mic to walk to, and your messages to them live. Church Hub serves it at /signal/<id>; urls are the addresses a phone on the church network opens (also shown with a QR code in Mixing › Rooms › Phone line check). No pairing is needed: the link is the key, for three hours. The steps come back once, here: later calls do not repeat them. Then for each mic: signal_phone_check, and signal_phone_summary at the end for the table that compares the mics.",
  input: z.object({
    title: z
      .string()
      .max(80)
      .default('Line check')
      .describe('Shown at the top of the page'),
    roomId: z
      .string()
      .optional()
      .describe('Ignored: Church Hub has one room for now'),
    steps: z
      .array(stepArg)
      .min(1)
      .max(48)
      .describe('The mics to walk to, in order'),
    signal: signalArg.default({ kind: 'pink-noise' }),
    allowOwnFile: z
      .boolean()
      .default(true)
      .describe('Offer "play a file from this phone" too'),
  }),
  permission: 'mixing.control',
  run: ({ title, steps, signal, allowOwnFile }) => {
    const resolved: SignalStep[] = steps.map((step) => {
      const model = step.model ?? step.profileId
      const detail =
        step.detail ??
        ([model, step.channel && `channel ${step.channel}`]
          .filter(Boolean)
          .join(' on ') ||
          undefined)
      return {
        label: step.label,
        ...(detail && { detail }),
        ...(step.instruction && { instruction: step.instruction }),
        ...(step.channel && { channel: step.channel }),
        ...(step.micId && { micId: step.micId }),
        ...(model && { model }),
        distanceCm: step.distanceCm ?? PHONE_REFERENCE.distanceCm,
      }
    })
    const session = createSignalSession({
      title,
      signal,
      steps: resolved,
      allowOwnFile,
    })
    const urls = signalPageUrls(session.id)
    return {
      sessionId: session.id,
      path: signalPagePath(session.id),
      urls,
      ...(urls.length === 0 && {
        network:
          "This computer has no network address: a phone can't open the page. Connect it to the church network, then signal_phone_check shows the link.",
      }),
      signal: describeSignal(signal),
      steps: session.steps,
      phoneVolume: PHONE_VOLUME_NOTE,
      phoneSpeaker: PHONE_SPEAKER_NOTE,
    }
  },
})
