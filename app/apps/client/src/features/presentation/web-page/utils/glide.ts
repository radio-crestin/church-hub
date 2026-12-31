const GLIDE_MS = 350
const RING_MS = 1600

let start: { from: DOMRect; hasFocus: boolean } | null = null

/**
 * The button in the middle goes: the one that takes its place starts from
 * there, with the keyboard if the choice was made with it.
 */
export function glideFrom(button: HTMLElement, hasFocus: boolean) {
  start = { from: button.getBoundingClientRect(), hasFocus }
}

/**
 * Brings `button` to its place from where the one before it stood, once, with a
 * ring around it for a moment, which alone says where it is when motion is reduced.
 */
export function glideHere(button: HTMLElement) {
  if (!start) return
  const { from, hasFocus } = start
  start = null
  if (hasFocus) button.focus()
  button.animate(
    [
      { outline: '3px solid var(--color-focus)', outlineOffset: '3px' },
      {
        outline: '3px solid var(--color-focus)',
        outlineOffset: '3px',
        offset: 0.75,
      },
      { outline: '3px solid transparent', outlineOffset: '3px' },
    ],
    { duration: RING_MS },
  )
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
