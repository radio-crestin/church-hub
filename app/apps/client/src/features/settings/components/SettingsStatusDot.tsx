import type { SettingsStatusTone } from '../registry'

const TONE_CLASS: Record<SettingsStatusTone, string> = {
  ok: 'bg-ok',
  busy: 'bg-fg-label',
  off: 'bg-fg-hint',
  error: 'ring-1 ring-inset ring-fg-label',
}

/** A 6px dot with the tone of a status; the status text says what it means. */
export function SettingsStatusDot({ tone }: { tone: SettingsStatusTone }) {
  return (
    <span
      className={`h-1.5 w-1.5 shrink-0 rounded-full ${TONE_CLASS[tone]}`}
      aria-hidden
    />
  )
}
