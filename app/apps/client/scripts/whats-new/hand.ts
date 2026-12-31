import type { BrowserContext, Locator, Page } from '@playwright/test'

/** The operator's hand in a clip: a cursor people see, moving at their pace. */
export interface Hand {
  move: (target: Locator) => Promise<void>
  click: (target: Locator) => Promise<void>
  /** Pulls from one point of the target to another, each a part of its width and height. */
  drag: (target: Locator, from: Point, to: Point) => Promise<void>
  type: (text: string) => Promise<void>
  /** Stays on what is shown, long enough to read it. */
  rest: (ms: number) => Promise<void>
}

export interface Point {
  x: number
  y: number
}

const MOVE_STEPS = 28
const MIDDLE: Point = { x: 0.5, y: 0.5 }

/** Draws the cursor in every page of the context: a recording has none. */
export async function showCursor(context: BrowserContext) {
  await context.addInitScript(() => {
    const draw = () => {
      const cursor = document.createElement('div')
      // A popover, so it stays above the app's own windows.
      cursor.popover = 'manual'
      cursor.style.cssText =
        'position:fixed;inset:auto;left:0;top:0;margin:0;border:0;padding:0;background:none;overflow:visible;pointer-events:none'
      cursor.innerHTML =
        '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2l15 11.5-6.6.9L16 21.6l-3 1.4-3.5-7.3L4 20z" fill="#fff" stroke="#111" stroke-width="1.4"/></svg>'
      document.documentElement.append(cursor)
      const raise = () => {
        if (cursor.matches(':popover-open')) cursor.hidePopover()
        cursor.showPopover()
      }
      raise()
      new MutationObserver(raise).observe(document.body, {
        subtree: true,
        attributeFilter: ['open'],
      })
      document.addEventListener(
        'mousemove',
        ({ clientX, clientY }) => {
          cursor.style.transform = `translate(${clientX - 3}px,${clientY - 2}px)`
        },
        true,
      )
    }
    if (document.body) draw()
    else addEventListener('DOMContentLoaded', draw)
  })
}

export function handOn(page: Page, start = { x: 760, y: 420 }): Hand {
  let at = start
  const move = async (target: Locator, part = MIDDLE) => {
    await target.scrollIntoViewIfNeeded()
    const box = await target.boundingBox()
    if (!box) throw new Error(`nothing to point at: ${target}`)
    const to = {
      x: box.x + box.width * part.x,
      y: box.y + box.height * part.y,
    }
    for (let step = 1; step <= MOVE_STEPS; step++) {
      const done = step / MOVE_STEPS
      const eased = done * done * (3 - 2 * done)
      await page.mouse.move(
        at.x + (to.x - at.x) * eased,
        at.y + (to.y - at.y) * eased,
      )
      await page.waitForTimeout(14)
    }
    at = to
  }
  return {
    move: (target) => move(target),
    click: async (target) => {
      await move(target)
      await page.waitForTimeout(180)
      await page.mouse.down()
      await page.mouse.up()
    },
    drag: async (target, from, to) => {
      await move(target, from)
      await page.waitForTimeout(180)
      await page.mouse.down()
      await move(target, to)
      await page.waitForTimeout(300)
      await page.mouse.up()
    },
    type: (text) => page.keyboard.type(text, { delay: 95 }),
    rest: (ms) => page.waitForTimeout(ms),
  }
}
