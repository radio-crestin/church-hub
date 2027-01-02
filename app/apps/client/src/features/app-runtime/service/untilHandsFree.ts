import { hasUnsaved, untilNothingUnsaved } from './unsavedText'

/** The user stopped typing, and let go of the page, this long ago. */
const CALM_MS = 1500
/** An open dialog or menu is waited for this long: one may be left open. */
const OPEN_DIALOG_MS = 30_000
const CHECK_MS = 250

/** `data-any-server`: it says the same on every server, and may close. */
const OPEN =
  '[role=dialog]:not([data-any-server]), [role=alertdialog], [role=menu], dialog[open]'

let lastTouched = 0
let isPressing = false
let watching = false

/** Remembers when the user last did something on the page, from the start. */
export function watchHands(): void {
  if (watching) return
  watching = true
  const options = { capture: true, passive: true }
  const touched = () => {
    lastTouched = Date.now()
  }
  for (const event of ['input', 'keydown', 'wheel', 'touchmove']) {
    document.addEventListener(event, touched, options)
  }
  document.addEventListener(
    'pointerdown',
    () => {
      isPressing = true
      touched()
    },
    options,
  )
  for (const event of ['pointerup', 'pointercancel']) {
    document.addEventListener(
      event,
      () => {
        isPressing = false
        touched()
      },
      options,
    )
  }
}

/**
 * Whether the page can be drawn anew now with nothing taken from the user's
 * hands: what they wrote is saved, they type, press and scroll nothing, and
 * no dialog or menu is open (`ignoreOpen`: one left open doesn't count).
 */
export const handsAreFree = ({ ignoreOpen = false } = {}): boolean =>
  !hasUnsaved() &&
  !isPressing &&
  Date.now() - lastTouched > CALM_MS &&
  (ignoreOpen || !document.querySelector(OPEN))

/** Resolves once handsAreFree, or `signal` ends the wait. */
export async function untilHandsFree(signal: AbortSignal): Promise<void> {
  const since = Date.now()
  const waitedForOpen = () => Date.now() - since > OPEN_DIALOG_MS
  while (!signal.aborted && !handsAreFree({ ignoreOpen: waitedForOpen() })) {
    await untilNothingUnsaved({ signal })
    await new Promise((resolve) => setTimeout(resolve, CHECK_MS))
  }
}
