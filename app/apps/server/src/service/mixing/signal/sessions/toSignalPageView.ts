import type { PhoneState, SignalPageView, SignalSession } from './types'

/** What the phone's page shows of a session: the steps' words, never their channels. */
export function toSignalPageView(
  session: SignalSession,
  phone: PhoneState | null,
): SignalPageView {
  return {
    title: session.title,
    signal: { kind: session.signal.kind },
    steps: session.steps.map(({ label, detail, instruction }) => ({
      label,
      ...(detail && { detail }),
      ...(instruction && { instruction }),
    })),
    step: session.step,
    status: session.status,
    message: session.message ?? null,
    prompt: session.prompt ?? null,
    allowOwnFile: session.allowOwnFile,
    phone,
    expiresInS: Math.max(
      0,
      Math.round((session.expiresAtMs - Date.now()) / 1000),
    ),
  }
}
