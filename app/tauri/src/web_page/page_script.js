/**
 * Runs in every frame of a web page on the screens, before the page's own
 * scripts (harden.rs). Whatever a browser opens in a window of its own would
 * show on the projector alone, where nobody clicks, and not on the preview. So
 * a question counts as closed, a new tab opens in the page's place, and a
 * drop-down list is drawn in the page itself.
 */
;(() => {
  const put = (owner, name, value) => {
    try {
      Object.defineProperty(owner, name, {
        value,
        writable: false,
        configurable: false,
      })
    } catch {
      // The page got there first, or has no such thing.
    }
  }
  const pathOf = (event) => event.composedPath?.() ?? [event.target]
  const stop = (event) => {
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  // Questions.
  put(window, 'alert', () => {})
  put(window, 'confirm', () => false)
  put(window, 'prompt', () => null)
  put(window, 'print', () => {})
  window.addEventListener(
    'beforeunload',
    (event) => event.stopImmediatePropagation(),
    true,
  )
  document.addEventListener('contextmenu', (e) => e.preventDefault(), true)

  // New tabs and windows.
  const isNew = (target) =>
    !!target &&
    !/^_(self|top|parent)$/i.test(target) &&
    ![...document.querySelectorAll('iframe, frame')].some(
      ({ name }) => name === target,
    )
  put(window, 'open', (address) => {
    if (address) window.top.location.href = new URL(address, document.baseURI)
    return window
  })
  const goInPlace = (element) => {
    const base = document.querySelector('base[target]')?.target
    if (isNew(element.target || base)) element.target = '_top'
  }
  window.addEventListener(
    'click',
    (event) => {
      const link = pathOf(event).find((it) => it.href && 'target' in it)
      if (link) goInPlace(link)
    },
    true,
  )
  window.addEventListener(
    'submit',
    ({ target: form, submitter }) => {
      if (isNew(submitter?.formTarget)) submitter.formTarget = '_top'
      goInPlace(form)
    },
    true,
  )

  // Pickers: files, dates, colours. A date can still be typed.
  const PICKERS = /^(file|color|date|datetime-local|month|week|time)$/
  const opensPicker = (it) => {
    const input = it instanceof HTMLLabelElement ? it.control : it
    return input instanceof HTMLInputElement && PICKERS.test(input.type)
  }
  window.addEventListener(
    'click',
    (event) => pathOf(event).some(opensPicker) && event.preventDefault(),
    true,
  )
  window.addEventListener(
    'focusin',
    ({ target }) => target.removeAttribute?.('list'),
    true,
  )
  put(HTMLInputElement.prototype, 'showPicker', () => {})
  for (const name of [
    'showOpenFilePicker',
    'showSaveFilePicker',
    'showDirectoryPicker',
  ]) {
    if (!(name in window)) continue
    const refuse = () =>
      Promise.reject(new DOMException('Not allowed', 'AbortError'))
    put(window, name, refuse)
  }

  // Drop-down lists.
  let list = null
  const isDropDown = (it) =>
    it instanceof HTMLSelectElement &&
    !it.multiple &&
    it.size < 2 &&
    !it.disabled
  const canChoose = (option) =>
    !option.disabled && !option.hidden && !option.parentElement?.disabled
  const choose = (select, index) => {
    if (index === select.selectedIndex) return
    select.selectedIndex = index
    select.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
    select.dispatchEvent(new Event('change', { bubbles: true }))
  }
  /** The next option that can be chosen, `step` by `step` from `index`. */
  const nextFrom = ({ options }, index, step) => {
    let at = index + step
    while (options[at] && !canChoose(options[at])) at += step
    return options[at] ? at : index
  }
  const close = () => {
    list?.box.remove()
    list = null
  }
  const mark = (index) => {
    if (!list) return
    list.marked = index
    for (const [at, row] of list.rows) {
      row.style.background = at === index ? '#0a63c9' : ''
      row.style.color = at === index ? '#fff' : ''
      if (at === index) row.scrollIntoView({ block: 'nearest' })
    }
  }
  const open = (select) => {
    close()
    const place = select.getBoundingClientRect()
    const below = window.innerHeight - place.bottom
    const isBelow = below >= Math.min(240, place.top)
    const box = document.createElement('div')
    const { font, direction } = getComputedStyle(select)
    Object.assign(box.style, {
      all: 'initial',
      position: 'fixed',
      zIndex: 2147483647,
      margin: 0,
      inset: 'auto',
      left: `${place.left}px`,
      [isBelow ? 'top' : 'bottom']:
        `${isBelow ? place.bottom : window.innerHeight - place.top}px`,
      minWidth: `${place.width}px`,
      maxHeight: `${Math.max(80, (isBelow ? below : place.top) - 8)}px`,
      boxSizing: 'border-box',
      overflowY: 'auto',
      padding: '4px 0',
      background: '#fff',
      color: '#111',
      border: '1px solid #888',
      borderRadius: '6px',
      boxShadow: '0 6px 24px rgb(0 0 0 / 30%)',
      font,
      direction,
      cursor: 'default',
    })
    // Its rows are out of the page's reach: no style of the page falls on them.
    const inside = box.attachShadow({ mode: 'closed' })
    const rows = new Map()
    const addRow = (text, isGroup, inGroup, option) => {
      const row = document.createElement('div')
      row.textContent = text || '\u00a0'
      Object.assign(row.style, {
        padding: `4px 14px 4px ${inGroup ? 28 : 14}px`,
        whiteSpace: 'nowrap',
        fontWeight: isGroup ? 'bold' : '',
        opacity: isGroup || canChoose(option) ? 1 : 0.5,
      })
      inside.append(row)
      if (!option || !canChoose(option)) return
      rows.set(option.index, row)
      row.addEventListener('mousemove', () => mark(option.index))
      row.addEventListener('click', () => {
        close()
        choose(select, option.index)
      })
    }
    let group = null
    for (const option of select.options) {
      if (option.hidden) continue
      const parent = option.parentElement
      if (parent instanceof HTMLOptGroupElement && parent !== group) {
        addRow(parent.label, true)
      }
      group = parent
      addRow(option.label, false, parent !== select, option)
    }
    // Inside an open dialog of the page, which lets nothing outside be clicked.
    const home = select.closest('dialog[open]') ?? document.documentElement
    home.append(box)
    if ('showPopover' in box) {
      box.popover = 'manual'
      box.showPopover()
    }
    list = { select, box, rows, marked: -1 }
    mark(select.selectedIndex)
  }

  window.addEventListener(
    'mousedown',
    (event) => {
      if (!event.isTrusted) return
      const path = pathOf(event)
      if (list && path.includes(list.box)) return event.preventDefault()
      const select = path.find(isDropDown)
      const wasOpen = list?.select
      close()
      if (!select) return
      event.preventDefault()
      select.focus()
      if (select !== wasOpen) open(select)
    },
    true,
  )
  window.addEventListener(
    'keydown',
    (event) => {
      const select = list?.select ?? pathOf(event).find(isDropDown)
      if (!select || !event.isTrusted) return
      const { key } = event
      const step = { ArrowUp: -1, ArrowDown: 1 }[key]
      if (list) {
        if (step) mark(nextFrom(select, list.marked, step))
        else if (key === 'Enter' || key === ' ') {
          const { marked } = list
          close()
          choose(select, marked)
        } else {
          close()
          if (key !== 'Escape') return
        }
      } else if (key === 'Enter' || key === ' ' || (step && event.altKey)) {
        open(select)
      } else if (step)
        choose(select, nextFrom(select, select.selectedIndex, step))
      else return
      stop(event)
    },
    true,
  )
  put(HTMLSelectElement.prototype, 'showPicker', function showPicker() {
    if (isDropDown(this)) open(this)
  })
  window.addEventListener('resize', close)
  window.addEventListener(
    'scroll',
    ({ target }) => target !== list?.box && close(),
    true,
  )
})()
