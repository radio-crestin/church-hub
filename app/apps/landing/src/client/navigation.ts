/**
 * The header's behaviour (src/components/SiteHeader.tsx): its hairline once
 * the page scrolls, the Product and Resources dropdowns, the mobile menu.
 */

const OPEN_DELAY_MS = 100
const CLOSE_DELAY_MS = 200
const WIDE_SCREEN = '(width >= 64rem)'

export function setUpNavigation() {
  const header = document.querySelector<HTMLElement>('[data-site-nav]')
  if (!header) return
  header.dataset.enhanced = ''
  markScrolled(header)
  setUpDropdowns(header)
  setUpMobileMenu(header)
}

/** The bar's bottom hairline appears once the page is no longer at its top. */
function markScrolled(header: HTMLElement) {
  const update = () =>
    header.toggleAttribute('data-scrolled', window.scrollY > 0)
  update()
  window.addEventListener('scroll', update, { passive: true })
}

interface Dropdown {
  root: HTMLElement
  trigger: HTMLButtonElement
  entries: HTMLAnchorElement[]
}

function setUpDropdowns(header: HTMLElement) {
  const dropdowns: Dropdown[] = [
    ...header.querySelectorAll<HTMLElement>('[data-nav-dropdown]'),
  ].map((root) => ({
    root,
    trigger: root.querySelector<HTMLButtonElement>('[data-nav-trigger]')!,
    entries: [...root.querySelectorAll<HTMLAnchorElement>('[data-nav-entry]')],
  }))
  let open: Dropdown | undefined
  /** Opened by the pointer resting on it, not by a click: leaving closes it. */
  let openedByHover = false
  let timer: number | undefined
  let lastPointer = 'mouse'

  const later = (action: () => void, delay: number) => {
    window.clearTimeout(timer)
    timer = window.setTimeout(action, delay)
  }

  const show = (dropdown: Dropdown, byHover: boolean) => {
    window.clearTimeout(timer)
    if (open && open !== dropdown) hide()
    open = dropdown
    openedByHover = byHover
    dropdown.root.dataset.open = ''
    dropdown.trigger.setAttribute('aria-expanded', 'true')
  }

  const hide = () => {
    window.clearTimeout(timer)
    if (!open) return
    delete open.root.dataset.open
    open.trigger.setAttribute('aria-expanded', 'false')
    open = undefined
  }

  const focusEntry = (dropdown: Dropdown, index: number) => {
    const count = dropdown.entries.length
    dropdown.entries[(index + count) % count]?.focus()
  }

  for (const dropdown of dropdowns) {
    const { root, trigger, entries } = dropdown

    root.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'mouse') return
      if (open === dropdown) return window.clearTimeout(timer)
      // Moving from one open dropdown to the next switches at once.
      if (open) return show(dropdown, true)
      later(() => show(dropdown, true), OPEN_DELAY_MS)
    })
    root.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'mouse') return
      if (open !== dropdown) return window.clearTimeout(timer)
      if (openedByHover) later(hide, CLOSE_DELAY_MS)
    })

    trigger.addEventListener('pointerdown', (event) => {
      lastPointer = event.pointerType
    })
    trigger.addEventListener('click', (event) => {
      const fromKeyboard = event.detail === 0
      if (open !== dropdown) {
        show(dropdown, false)
        if (fromKeyboard) focusEntry(dropdown, 0)
      } else if (openedByHover && lastPointer === 'mouse' && !fromKeyboard) {
        openedByHover = false // A click on a panel the hover opened keeps it.
      } else {
        hide()
      }
    })

    trigger.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        show(dropdown, false)
        focusEntry(dropdown, event.key === 'ArrowDown' ? 0 : -1)
      } else if (event.key === 'Escape' && open === dropdown) {
        hide()
      }
    })

    root.addEventListener('keydown', (event) => {
      const index = entries.indexOf(event.target as HTMLAnchorElement)
      if (index === -1) return
      const moves: Record<string, number> = {
        ArrowDown: index + 1,
        ArrowUp: index - 1,
        Home: 0,
        End: -1,
      }
      if (event.key in moves) {
        event.preventDefault()
        focusEntry(dropdown, moves[event.key])
      } else if (event.key === 'Escape') {
        hide()
        trigger.focus()
      }
    })

    // Tabbing past the last link, or back past the trigger, closes it.
    root.addEventListener('focusout', (event) => {
      const next = event.relatedTarget as Node | null
      if (open === dropdown && next && !root.contains(next)) hide()
    })

    for (const entry of entries) entry.addEventListener('click', hide)
  }

  document.addEventListener('pointerdown', (event) => {
    if (open && !open.root.contains(event.target as Node)) hide()
  })
}

function setUpMobileMenu(header: HTMLElement) {
  const button = header.querySelector<HTMLButtonElement>('[data-menu-button]')
  const menu = header.querySelector<HTMLElement>('[data-site-menu]')
  if (!button || !menu) return
  const page = [...document.body.children].filter(
    (element): element is HTMLElement =>
      element instanceof HTMLElement && !element.contains(header),
  )
  const isOpen = () => button.getAttribute('aria-expanded') === 'true'

  const setOpen = (open: boolean) => {
    button.setAttribute('aria-expanded', String(open))
    button.setAttribute(
      'aria-label',
      (open ? button.dataset.labelClose : button.dataset.labelOpen) ?? '',
    )
    header.toggleAttribute('data-menu-open', open)
    document.documentElement.toggleAttribute('data-menu-open', open)
    // Only the bar and the menu answer while it is open.
    for (const element of page) element.inert = open
  }

  const close = (returnFocus: boolean) => {
    if (!isOpen()) return
    setOpen(false)
    if (returnFocus) button.focus()
  }

  button.addEventListener('click', () => {
    if (isOpen()) return close(true)
    setOpen(true)
    menu.querySelector<HTMLElement>('a, button')?.focus()
  })
  header.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) close(true)
  })
  for (const link of menu.querySelectorAll('a')) {
    link.addEventListener('click', () => close(false))
  }
  window
    .matchMedia(WIDE_SCREEN)
    .addEventListener('change', (event) => event.matches && close(false))
}
