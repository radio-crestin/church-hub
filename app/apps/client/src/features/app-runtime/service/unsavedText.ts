/**
 * What the user wrote on this page and didn't save or send: starting the
 * page over (the church computer went off, or is on again) waits for it.
 */

/** Fields typed in, their text not in a save yet. */
const typed = new Set<HTMLElement>()
/** Editors that say themselves they hold unsaved changes. */
const editors = new Set<symbol>()
/** Pages out of the document that come back as they were left (kept-pages), and whether an editor in them holds changes. */
const hiddenPages = new Map<HTMLElement, boolean>()
/** Told while the page waits, its server gone (PcGoneNotice). */
let waitingShown: (waiting: boolean) => void = () => {}
/** The user goes on without what they wrote. */
let goOn = () => {}
let wentOn = false

const CHECK_MS = 1000

/** Choices, and searches (one that is no `type=search` says so to a phone's keyboard, or by the arrow keys it leaves to the slides): no text to save. */
const NO_TEXT = [
  'select',
  ...['checkbox', 'radio', 'range', 'color', 'file', 'search'].map(
    (type) => `[type=${type}]`,
  ),
  '[inputmode=search]',
  '[role=combobox]',
  'input[data-slide-navigation]',
].join()

function noteTyped({ target }: Event) {
  if (!(target instanceof HTMLElement) || target.matches(NO_TEXT)) return
  typed.add(target)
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

const isHidden = (field: HTMLElement) =>
  [...hiddenPages.keys()].some((page) => page.contains(field))

const isOnPage = (field: HTMLElement) => field.isConnected || isHidden(field)

function textOf(field: HTMLElement): string {
  const isInput =
    field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
  return ((isInput ? field.value : field.textContent) ?? '').trim()
}

/** Requests that only try what was typed, or look for it. */
const NOT_SAVES = /\/(test|search-history|ai-search)$/

/**
 * Adds each value in `json`, whole, as a field shows it. A setting's value is
 * JSON of its own; a text that only looks like it is taken as it is.
 */
function addValues(json: string, values: Set<string>): void {
  JSON.parse(json, (_key, value) => {
    if (typeof value === 'object') return value
    const text = String(value).trim()
    values.add(text)
    if (/^[[{]/.test(text)) {
      try {
        addValues(text, values)
      } catch {
        // "[Chorus]": a text, not JSON.
      }
    }
    return value
  })
}

/**
 * A request is about to leave: which fields it saves, on the page that shows
 * (a hidden one saves nothing) and with their text in it whole. Call what it
 * returns once the server took it. Any other field stays unsaved, however
 * long ago it was written: most forms wait for their Save button.
 */
export function savingText(url: string, sent: RequestInit['body']): () => void {
  forgetGone()
  if (typeof sent !== 'string' || !typed.size || NOT_SAVES.test(url)) {
    return () => {}
  }
  const values = new Set<string>()
  addValues(sent, values)
  const saving = [...typed]
    .filter((field) => !isHidden(field) && values.has(textOf(field)))
    .map((field) => ({ field, text: textOf(field) }))
  return () => {
    for (const { field, text } of saving) {
      if (textOf(field) === text) typed.delete(field)
    }
  }
}

function forgetGone() {
  for (const field of typed) {
    if (!isOnPage(field) || !textOf(field)) typed.delete(field)
  }
}

/** Whether anything written here isn't saved, on a hidden page too. */
export function hasUnsaved(): boolean {
  forgetGone()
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
  forgetGone()
  return {
    hasUnsaved() {
      forgetGone()
      return hasEditor || [...typed].some((field) => page.contains(field))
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
  if (sayWaiting) waitingShown(true)
  const goneOn = new Promise<true>((resolve) => {
    goOn = () => resolve(true)
  })
  const nextCheck = () =>
    new Promise<false>((resolve) => setTimeout(() => resolve(false), CHECK_MS))
  while (hasUnsaved() && !signal?.aborted) {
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
