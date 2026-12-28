import type { ReactNode } from 'react'

interface MixerBarProps {
  children: ReactNode
}

/** The open mixer's own row, right over its faders: what of a console is shown, or what a virtual mixer does now. */
export function MixerBar({ children }: MixerBarProps) {
  return (
    <div
      data-testid="mixer-bar"
      className="@container flex shrink-0 items-center gap-2"
    >
      {children}
    </div>
  )
}
