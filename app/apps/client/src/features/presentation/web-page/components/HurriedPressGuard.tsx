/**
 * Over the whole preview for a moment after its page went on or off the
 * screens, or was set up first: buttons come, go and move then, and the second
 * press of a hurried hand is for none of them. Its box is positioned.
 */
export function HurriedPressGuard() {
  return (
    <div
      className="absolute inset-0 z-20"
      data-testid="web-page-press-guard"
      aria-hidden
    />
  )
}
