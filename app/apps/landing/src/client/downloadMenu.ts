/**
 * The download buttons' menus of other systems (src/components/DownloadCta.tsx),
 * a WAI-ARIA menu button: Enter, Space or ↓ open it on the first item, ↑ on
 * the last; the arrows, Home and End move; Esc closes it back to its button;
 * Tab, choosing an item or a click outside close it.
 */

interface Menu {
  root: HTMLElement
  button: HTMLButtonElement
  list: HTMLElement
}

let openMenu: Menu | null = null

function itemsOf(menu: Menu) {
  return [
    ...menu.list.querySelectorAll<HTMLElement>('[role="menuitem"]'),
  ].filter((item) => !item.hidden)
}

/** Focuses the item at `index`, wrapping around both ends. */
function focusItem(menu: Menu, index: number) {
  const items = itemsOf(menu)
  items[(index + items.length) % items.length]?.focus()
}

function close(menu: Menu) {
  menu.list.hidden = true
  menu.button.setAttribute('aria-expanded', 'false')
  if (openMenu === menu) openMenu = null
}

function open(menu: Menu, first: 'first' | 'last') {
  if (openMenu && openMenu !== menu) close(openMenu)
  menu.list.hidden = false
  menu.button.setAttribute('aria-expanded', 'true')
  openMenu = menu
  focusItem(menu, first === 'first' ? 0 : -1)
}

function onButtonKey(menu: Menu, event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    open(menu, event.key === 'ArrowDown' ? 'first' : 'last')
  } else if (event.key === 'Escape' && !menu.list.hidden) {
    close(menu)
  }
}

function onItemKey(menu: Menu, event: KeyboardEvent) {
  const items = itemsOf(menu)
  const current = items.indexOf(document.activeElement as HTMLElement)
  const target: Record<string, number> = {
    ArrowDown: current + 1,
    ArrowUp: current - 1,
    Home: 0,
    End: items.length - 1,
  }
  if (event.key in target) {
    event.preventDefault()
    focusItem(menu, target[event.key])
  } else if (event.key === 'Escape') {
    event.preventDefault()
    close(menu)
    menu.button.focus()
  } else if (event.key === 'Tab') {
    // From the button, the browser's Tab moves on past the menu.
    menu.button.focus()
    close(menu)
  } else if (event.key === ' ') {
    event.preventDefault()
    items[current]?.click()
  }
}

function setUpMenu(menu: Menu) {
  menu.button.addEventListener('click', () =>
    menu.list.hidden ? open(menu, 'first') : close(menu),
  )
  menu.button.addEventListener('keydown', (event) => onButtonKey(menu, event))
  menu.list.addEventListener('keydown', (event) => onItemKey(menu, event))
  // The download starts; the menu gets out of the way.
  menu.list.addEventListener('click', (event) => {
    if (!(event.target as Element).closest('[role="menuitem"]')) return
    close(menu)
    menu.button.focus()
  })
}

function menuIn(root: HTMLElement): Menu {
  const button = root.querySelector<HTMLButtonElement>('[data-cta-menu-button]')
  const list = root.querySelector<HTMLElement>('[data-cta-menu]')
  if (!button || !list)
    throw new Error('A download menu lacks its button or list')
  return { root, button, list }
}

export function setUpDownloadMenus() {
  const roots = document.querySelectorAll<HTMLElement>('[data-cta-split]')
  for (const root of roots) setUpMenu(menuIn(root))
  document.addEventListener('pointerdown', (event) => {
    if (openMenu && !openMenu.root.contains(event.target as Node)) {
      close(openMenu)
    }
  })
}
