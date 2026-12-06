import type { ReactNode } from 'react'

interface PreviewStageProps {
  /** The live preview; it fills the room above the controls (a size container). */
  children: ReactNode
  /** The row pinned to the bottom, usually `PreviewNavControls`. */
  controls?: ReactNode
  /** Padding around the stage. */
  className?: string
}

/**
 * A panel's live preview with its controls. On a computer the stage fills the
 * panel: the controls sit at its bottom and the screen takes the room above
 * them, as large as its proportions allow and centred both ways, so the panel
 * keeps the height its row gives it whatever is on screen. On a phone both
 * simply stack.
 */
export function PreviewStage({
  children,
  controls,
  className = '',
}: PreviewStageProps) {
  // `contain: inline-size`: the stage takes the panel's width and never widens
  // it, so on a narrow window the controls cannot push the page sideways.
  return (
    <div
      className={`flex flex-col lg:flex-1 lg:min-h-0 [contain:inline-size] ${className}`}
    >
      <div
        data-testid="preview-stage-screen"
        className="flex items-center lg:flex-1 lg:min-h-0 lg:[container-type:size]"
      >
        <div className="w-full">{children}</div>
      </div>
      {controls}
    </div>
  )
}
