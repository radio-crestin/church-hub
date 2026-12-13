import { BatteryFull, Signal, Wifi } from 'lucide-react'
import type { ComponentProps } from 'react'

/** The status bar iOS draws over every app: the time, the signal, the battery. */
function StatusBar() {
  return (
    <div className="iphone-status" aria-hidden="true">
      <span className="tabular-nums">9:41</span>
      <span className="iphone-status-icons">
        <Signal strokeWidth={2.5} />
        <Wifi strokeWidth={2.5} />
        <BatteryFull strokeWidth={2} />
      </span>
    </div>
  )
}

/**
 * An iPhone drawn to its real proportions (393 × 852 points behind a thin
 * bezel), its side buttons, Dynamic Island and home bar; the app it shows
 * fills the screen below the status bar.
 */
export function IPhone({
  children,
  className = '',
  ...figure
}: ComponentProps<'figure'>) {
  return (
    <figure className={`iphone ${className}`} {...figure}>
      <div className="iphone-body">
        <span className="iphone-key iphone-action" aria-hidden="true" />
        <span className="iphone-key iphone-volume-up" aria-hidden="true" />
        <span className="iphone-key iphone-volume-down" aria-hidden="true" />
        <span className="iphone-key iphone-power" aria-hidden="true" />
        <div className="iphone-screen">
          <StatusBar />
          <div className="iphone-app">{children}</div>
          <span className="iphone-island" aria-hidden="true" />
          <span className="iphone-home" aria-hidden="true" />
        </div>
      </div>
    </figure>
  )
}
