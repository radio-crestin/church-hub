import { type DrawnTooltip, drawTooltip } from './drawTooltip'
import { type FoundTooltip, findTooltip, tooltipOf } from './findTooltip'

/** How long the mouse rests on a button before its tooltip shows. */
const HOVER_DELAY_MS = 350
/** Moving on this soon after a tooltip, the next one shows at once. */
const MOVE_ON_MS = 300
const FOCUS_KEYS = /^(Tab|Arrow|Home|End)/

/**
 * The app's one tooltip, for every page: resting the mouse on a button, or
 * reaching it with the keyboard, shows what it does (findTooltip says which
 * text). Never on touch, and it takes no clicks. Call it once, at startup.
 */
export function installTooltips(): void {
  let shown: { target: FoundTooltip; drawn: DrawnTooltip } | null = null
  let hovered: Element | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let hiddenAt = Number.NEGATIVE_INFINITY
  let movedByKeyboard = false
  let mouseAt = ''

  // Only while a tooltip shows: its button can go away, or change what it says.
  const changes = new MutationObserver(() => {
    if (!shown) return
    const { anchor, text } = shown.target
    const now = anchor.isConnected ? tooltipOf(anchor) : ''
    if (!now) hide()
    else if (now !== text) show({ anchor, text: now })
  })

  function hide() {
    clearTimeout(timer)
    if (!shown) return
    changes.disconnect()
    shown.drawn.remove()
    shown = null
    hiddenAt = performance.now()
  }

  function show(target: FoundTooltip) {
    hide()
    shown = { target, drawn: drawTooltip(target) }
    changes.observe(document.body, {
      attributes: true,
      attributeFilter: ['aria-label', 'aria-expanded', 'data-tooltip'],
      childList: true,
      subtree: true,
    })
  }

  function onPointerOver(event: PointerEvent) {
    if (event.pointerType === 'touch' || event.buttons !== 0) return
    // The page scrolled under a resting mouse, to what the keyboard reached.
    const at = `${event.screenX},${event.screenY}`
    if (movedByKeyboard && at === mouseAt) return
    mouseAt = at
    movedByKeyboard = false
    const target = findTooltip(event.target)
    if (target?.anchor === hovered) return
    hide()
    hovered = target?.anchor ?? null
    if (!target) return
    const delay = performance.now() - hiddenAt < MOVE_ON_MS ? 0 : HOVER_DELAY_MS
    timer = setTimeout(() => {
      const { anchor } = target
      const text = anchor.isConnected ? tooltipOf(anchor) : ''
      if (text) show({ anchor, text })
    }, delay)
  }

  function onPointerLeave() {
    hovered = null
    hide()
  }

  function onPointerDown() {
    movedByKeyboard = false
    hide()
  }

  function onKeyDown(event: KeyboardEvent) {
    movedByKeyboard = FOCUS_KEYS.test(event.key)
    if (['Escape', 'Enter', ' '].includes(event.key)) hide()
  }

  function onFocusIn(event: FocusEvent) {
    if (!movedByKeyboard || !(event.target instanceof HTMLElement)) return
    const text = tooltipOf(event.target)
    if (text) show({ anchor: event.target, text })
  }

  const listen = { capture: true, passive: true }
  document.addEventListener('pointerover', onPointerOver, listen)
  document.documentElement.addEventListener('pointerleave', onPointerLeave)
  document.addEventListener('pointerdown', onPointerDown, listen)
  document.addEventListener('keydown', onKeyDown, listen)
  document.addEventListener('focusin', onFocusIn, listen)
  document.addEventListener('focusout', hide, listen)
  document.addEventListener('scroll', () => shown?.drawn.place(), listen)
  window.addEventListener('resize', hide)
  window.addEventListener('blur', hide)
}
