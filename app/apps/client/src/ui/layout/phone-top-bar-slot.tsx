import type { Ref } from 'react'

/**
 * Where a phone's top bar is drawn (`PhoneTopBar`): fixed above what scrolls,
 * its colour behind the status bar. Its height is held from the first paint,
 * so no page jumps.
 */
export function PhoneTopBarSlot({ ref }: { ref: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      data-phone-top-bar=""
      className="safe-area-top box-content h-14 shrink-0 border-b border-line bg-panel"
    />
  )
}
