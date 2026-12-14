/**
 * Whether the device is used by touch: a phone or a tablet (the phone apps and
 * the web app on either). Their keyboard is on the screen, so a field focused
 * on its own would pop it up over the page. A computer, touchscreen laptops
 * too, has a mouse that hovers and points finely.
 */
export function isTouchScreen(): boolean {
  return !window.matchMedia('(hover: hover) and (pointer: fine)').matches
}
