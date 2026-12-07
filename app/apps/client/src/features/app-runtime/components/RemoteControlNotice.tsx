import { Monitor } from 'lucide-react'

interface RemoteControlNoticeProps {
  /** What stays on the church computer while this page controls it. */
  text: string
}

/**
 * One quiet line over a page the web app runs on the church computer: what
 * it does happens there (its speakers, OBS), this device only controls it.
 */
export function RemoteControlNotice({ text }: RemoteControlNoticeProps) {
  return (
    <p
      data-testid="remote-control-notice"
      className="flex shrink-0 items-start gap-2 text-sm text-fg-hint"
    >
      <Monitor className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} />
      {text}
    </p>
  )
}
