const GLIDE_MS = 350

let start: DOMRect | null = null

/** The button in the middle goes: the one that takes its place starts from there. */
export function glideFrom(button: Element | null) {
  start = button?.getBoundingClientRect() ?? null
}

/** Brings `button` to its place from where the one before it stood, once. */
export function glideHere(button: Element) {
  const from = start
  start = null
  if (!from) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const to = button.getBoundingClientRect()
  const x = from.x + from.width / 2 - (to.x + to.width / 2)
  const y = from.y + from.height / 2 - (to.y + to.height / 2)
  const scale = from.height / to.height
  button.animate(
    [
      { transform: `translate(${x}px, ${y}px) scale(${scale})` },
      { transform: 'none' },
    ],
    { duration: GLIDE_MS, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' },
  )
}
