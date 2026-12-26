import { visibleWords } from './visibleWords'

export interface FoundTooltip {
  anchor: HTMLElement
  text: string
}

/** Switches and checkboxes are not here: their label stands beside them. */
const CONTROL =
  ':is(button, summary, a[href], [role="button"], [role="link"], [role="menuitem"], [role="menuitemradio"], [role="tab"], [role="radio"], [role="option"]):not([role="switch"], [role="checkbox"])'

/** Two letters together: "A+", "×" and a count such as "3" say nothing alone. */
const WORD = /\p{L}{2}/u

/** Its letters and digits alone: "Hide (Esc)" says no more than "Hide" beside an Esc keycap. */
function bare(text: string): string {
  return text.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()
}

/** Whether some of its text is cut off, on one line or after a few. */
function isCutOff(element: HTMLElement): boolean {
  return [element, ...element.querySelectorAll<HTMLElement>('*')].some(
    (part) =>
      // Screen-reader text sits in a box of one pixel.
      part.clientWidth > 1 &&
      (part.scrollWidth > part.clientWidth ||
        part.scrollHeight > part.clientHeight) &&
      getComputedStyle(part).overflow !== 'visible',
  )
}

/** The name screen readers read: its label, or the text it points at. */
export function labelOf(element: HTMLElement): string {
  const ids = element.getAttribute('aria-labelledby')?.split(/\s+/) ?? []
  const label = ids.length
    ? ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
    : (element.getAttribute('aria-label') ?? '')
  return label.trim()
}

/**
 * What the element's tooltip says now, or '' for none:
 * - its `data-tooltip`, unless that only repeats words already in full view
 *   (`data-tooltip=""` keeps the tooltip away);
 * - else, for a button that shows no words, its label for screen readers.
 * A button whose menu is open has none: it would cover the menu.
 */
export function tooltipOf(element: HTMLElement): string {
  if (element.matches('[aria-haspopup][aria-expanded="true"]')) return ''
  const own = element.dataset.tooltip?.trim()
  if (own === '') return ''
  if (own) {
    const isShown = bare(visibleWords(element)).includes(bare(own))
    return isShown && !isCutOff(element) ? '' : own
  }
  if (!element.matches(CONTROL) || WORD.test(visibleWords(element))) return ''
  return labelOf(element)
}

/** The tooltip for what is under the mouse: its own, or the nearest around it. */
export function findTooltip(target: EventTarget | null): FoundTooltip | null {
  let element = target instanceof Element ? target : null
  while (element) {
    if (element instanceof HTMLElement) {
      const text = tooltipOf(element)
      if (text) return { anchor: element, text }
      // A button speaks for itself: what is around it has another meaning.
      if (element.matches(CONTROL)) return null
    }
    element = element.parentElement
  }
  return null
}
