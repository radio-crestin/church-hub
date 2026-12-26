/**
 * Where the user is on the page, kept while it starts over on another
 * server: its address stays by itself, how far its lists are scrolled here.
 */
const STORAGE_KEY = 'church-hub-kept-place'
/** A page's list has loaded within this, or its place is let go. */
const RESTORE_MS = 10_000

interface Scrolled {
  path: string
  top: number
}

interface Place {
  page: string
  scrolled: Scrolled[]
}

/** An element's place in the page, by its position among its siblings. */
function pathOf(element: Element): string {
  const parent = element.parentElement
  if (!parent) return element.tagName
  const index = [...parent.children].indexOf(element) + 1
  return `${pathOf(parent)} > :nth-child(${index})`
}

const thisPage = () => window.location.pathname

export function keepPlace(): void {
  const scrolled = [...document.querySelectorAll('*')]
    .filter((element) => element.scrollTop > 0)
    .map((element) => ({ path: pathOf(element), top: element.scrollTop }))
  sessionStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ page: thisPage(), scrolled } satisfies Place),
  )
}

/** Scrolls the page back to where keepPlace left it, as its lists load. */
export function restorePlace(): void {
  const stored = sessionStorage.getItem(STORAGE_KEY)
  sessionStorage.removeItem(STORAGE_KEY)
  if (!stored) return
  const { page, scrolled } = JSON.parse(stored) as Place
  let left = scrolled
  const until = Date.now() + RESTORE_MS
  const scrollWhatLoaded = () => {
    if (thisPage() !== page) return
    left = left.filter(({ path, top }) => {
      const element = document.querySelector(path)
      if (!element || element.scrollHeight - element.clientHeight < top) {
        return true
      }
      element.scrollTop = top
      return false
    })
    if (left.length > 0 && Date.now() < until) {
      requestAnimationFrame(scrollWhatLoaded)
    }
  }
  scrollWhatLoaded()
}
