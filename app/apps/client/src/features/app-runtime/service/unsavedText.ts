/**
 * What the user wrote on this page and didn't save or send: starting the
 * page over (the church computer went off, or is on again) waits for it.
 */

/** Fields typed in, and when last. */
const typed = new Map<HTMLElement, number>()
/** Editors that say themselves they hold unsaved changes. */
const editors = new Set<symbol>()
/** Pages out of the document that come back as they were left (kept-pages), and whether an editor in them holds changes. */
const hiddenPages = new Map<HTMLElement, boolean>()
/** Told while the page waits, its server gone (PcGoneNotice). */
let waitingShown: (waiting: boolean) => void = () => {}
/** The user goes on without what they wrote. */
let goOn = () => {}
let wentOn = false

/** A one-line field is done with this long after the last key in it (it saves by itself). */
const LINE_IDLE_MS = 2 * 60 * 1000
const CHECK_MS = 1000

function noteTyped({ target }: Event) {
  if (!(target instanceof HTMLElement)) return
  typed.set(target, Date.now())
  wentOn = false
}

/** Remembers the fields the user types in, from the start. */
export function watchTypedText(): void {
  document.addEventListener('input', noteTyped, {
    capture: true,
    passive: true,
  })
}

/** An editor holds unsaved changes until the returned function is called. */
export function holdUnsaved(): () => void {
  const editor = Symbol()
  editors.add(editor)
  wentOn = false
  return () => editors.delete(editor)
}

/** A search is no text to save; a list's search field is told by its data-slide-navigation (isSearchFieldSlideKey). */
const isSearch = (field: HTMLElement) =>
  field.matches('[type=search], [role=combobox], input[data-slide-navigation]')

const isOnPage = (field: HTMLElement) =>
  field.isConnected ||
  [...hiddenPages.keys()].some((page) => page.contains(field))

function isUnsaved(
  field: HTMLElement,
  typedAt: number,
  lineIdleMs: number,
): boolean {
  if (!isOnPage(field) || isSearch(field)) return false
  if (field instanceof HTMLInputElement) {
    return field.value !== '' && Date.now() - typedAt < lineIdleMs
  }
  const text =
    field instanceof HTMLTextAreaElement ? field.value : field.textContent
  return Boolean(text?.trim())
}

function forgetSaved(lineIdleMs = LINE_IDLE_MS) {
  for (const [field, typedAt] of typed) {
    if (!isUnsaved(field, typedAt, lineIdleMs)) typed.delete(field)
  }
}

/** Whether anything written here isn't saved, on a hidden page too. */
export function hasUnsaved(lineIdleMs = LINE_IDLE_MS): boolean {
  forgetSaved(lineIdleMs)
  return (
    typed.size > 0 ||
    editors.size > 0 ||
    [...hiddenPages.values()].some(Boolean)
  )
}

/** What the user wrote on a page that is hidden, not closed. */
export interface HiddenPageText {
  hasUnsaved: () => boolean
  release: () => void
}

/**
 * Keeps in mind the unsaved text of a page about to be hidden: its fields
 * leave the document and its editors let go, yet it all comes back with it.
 */
export function holdHiddenPage(page: HTMLElement): HiddenPageText {
  const hasEditor = editors.size > 0
  hiddenPages.set(page, hasEditor)
  forgetSaved()
  return {
    hasUnsaved() {
      forgetSaved()
      return (
        hasEditor || [...typed.keys()].some((field) => page.contains(field))
      )
    },
    release() {
      hiddenPages.delete(page)
    },
  }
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
    goOn = () => resolve(true)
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

/** Goes on without what the user wrote: they said so. */
export function goOnWithoutText(): void {
  wentOn = true
  goOn()
}

/** Whether they said so, and wrote no more since: nothing asks them again. */
export const goesOnWithoutText = (): boolean => wentOn
