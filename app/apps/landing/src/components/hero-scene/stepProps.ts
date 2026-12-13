/** The `data-step` attributes the player (src/client/tour.ts) switches. */
export function stepProps(index: number) {
  return {
    'data-step': index,
    'data-active': index === 0 ? '' : undefined,
    'aria-hidden': index !== 0,
  }
}
