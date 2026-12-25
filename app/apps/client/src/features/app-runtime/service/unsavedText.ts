/**
 * What the user wrote on this page and didn't save or send: starting the
 * page over (the church computer went off, or is on again) waits for it.
 */

/** Fields typed in, and when last. */
const typed = new Map<HTMLElement, number>()
/** Editors that say themselves they hold unsaved changes. */
const editors = new Set<symbol>()
/** Told while the page waits, its server gone (PcGoneNotice). */
let waitingShown: (waiting: boolean) => void = () => {}
/** The user goes on without what they wrote. */
let goOn = () => {}
let wentOn = false

/** A one-line field is done with this long after the last key in it (it saves by itself). */
const LINE_IDLE_MS = 2 * 60 * 1000
const CHECK_MS = 1000

/** Remembers the fields the user types in (once, at the start). */
export function watchTypedText(): void {
  document.addEventListener(
    'input',
    ({ target }) => {
      if (target instanceof HTMLElement) typed.set(target, Date.now())
    },
    { capture: true, passive: true },
  )
}

/** An editor holds unsaved changes until the returned function is called. */
export function holdUnsaved(): () => void {
  const editor = Symbol()
  editors.add(editor)
  return () => editors.delete(editor)
}

/** A search is no text to save; a list's search field is told by its data-slide-navigation (isSearchFieldSlideKey). */
const isSearch = (field: HTMLElement) =>
  field.matches('[type=search], [role=combobox], input[data-slide-navigation]')

function isUnsaved(
  field: HTMLElement,
  typedAt: number,
  lineIdleMs: number,
): boolean {
  if (!field.isConnected || isSearch(field)) return false
  if (field instanceof HTMLInputElement) {
    return field.value !== '' && Date.now() - typedAt < lineIdleMs
  }
  const text =
    field instanceof HTMLTextAreaElement ? field.value : field.textContent
  return Boolean(text?.trim())
}

function hasUnsaved(lineIdleMs = LINE_IDLE_MS): boolean {
  for (const [field, typedAt] of typed) {
    if (!isUnsaved(field, typedAt, lineIdleMs)) typed.delete(field)
  }
  return typed.size > 0 || editors.size > 0
}

/**
 * Resolves once nothing written here would be lost, the user goes on
 * without it, or `signal` stops the wait. `sayWaiting`: the page's server
 * is gone, so nothing saves by itself any more: it says what it waits for
 * (PcGoneNotice), and what was being written then stays until they decide.
 */
export async function untilNothingUnsaved({
  sayWaiting = false,
  signal,
}: {
  sayWaiting?: boolean
  signal?: AbortSignal
} = {}): Promise<void> {
  if (!hasUnsaved()) return
  const lineIdleMs = sayWaiting ? Number.POSITIVE_INFINITY : LINE_IDLE_MS
  if (sayWaiting) waitingShown(true)
  const goneOn = new Promise<true>((resolve) => {
    goOn = () => {
      wentOn = true
      resolve(true)
    }
  })
  const nextCheck = () =>
    new Promise<false>((resolve) => setTimeout(() => resolve(false), CHECK_MS))
  while (hasUnsaved(lineIdleMs) && !signal?.aborted) {
    if (await Promise.race([goneOn, nextCheck()])) break
  }
  waitingShown(false)
}

/** Hears when the page waits for the user's text, its server gone. */
export function onWaitingForText(show: (waiting: boolean) => void): () => void {
  waitingShown = show
  return () => {
    waitingShown = () => {}
  }
}

/** Starts over without what the user wrote: they said so. */
export const goOnWithoutText = (): void => goOn()

/** Whether they said so: nothing asks them again on the way out. */
export const goesOnWithoutText = (): boolean => wentOn
