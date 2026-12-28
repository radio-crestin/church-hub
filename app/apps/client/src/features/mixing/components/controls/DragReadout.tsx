import { createPagePortal } from '~/features/kept-pages/service/createPagePortal'

interface DragReadoutProps {
  pointer: { x: number; y: number } | null
  text: string
}

/** The value next to the pointer while a control is dragged. */
export function DragReadout({ pointer, text }: DragReadoutProps) {
  if (!pointer) return null
  return createPagePortal(
    <div
      aria-hidden="true"
      data-testid="mixing-drag-readout"
      className="pointer-events-none fixed z-50 rounded-md border border-line bg-raised px-2 py-1 text-xs tabular-nums text-fg shadow-popover"
      style={{ left: pointer.x + 14, top: pointer.y - 30 }}
    >
      {text}
    </div>,
    document.body,
  )
}
