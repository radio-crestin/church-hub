import { z } from 'zod'

import { sessionIdArg, signalArg } from './signalInputs'
import { defineTool } from '../../mcp/defineTool'
import { updateSignalSession } from '../../signal/sessions/updateSignalSession'

export const signalPhoneUpdateTool = defineTool({
  name: 'signal_phone_update',
  description:
    'Change what the phone\'s test-signal page shows: move to a step, write a message to the user (in their language), change the signal, or end it ("done" thanks them; "cancelled" stops it). Returns only what changed and the current step\'s label; verbose returns the whole session (the steps came back from signal_phone_start already).',
  input: z.object({
    sessionId: sessionIdArg,
    step: z.number().int().min(1).optional(),
    message: z.string().max(500).nullable().optional(),
    tone: z.enum(['info', 'ok', 'warn']).optional(),
    signal: signalArg.optional(),
    status: z.enum(['active', 'done', 'cancelled']).optional(),
    verbose: z
      .boolean()
      .default(false)
      .describe('Return the whole session instead of what changed'),
  }),
  permission: 'mixing.control',
  run: ({ sessionId, step, message, tone, signal, status, verbose }) => {
    const session = updateSignalSession(sessionId, {
      ...(step !== undefined && { step: step - 1 }),
      ...(message !== undefined && {
        message: message === null ? null : { text: message, tone },
      }),
      ...(signal && { signal }),
      ...(status && { status }),
    })
    if (verbose) return session
    return {
      sessionId: session.id,
      step: session.step + 1,
      label: session.steps[session.step]?.label,
      status: session.status,
      ...(session.message && { message: session.message }),
      ...(signal && { signal: session.signal }),
      ...(status === 'done' && { summaryWith: 'signal_phone_summary' }),
    }
  },
})
