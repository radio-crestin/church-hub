import { expect, type Page } from '@playwright/test'

export const PHONES = [
  { width: 390, height: 844 },
  { width: 360, height: 800 },
]

/**
 * What sticks out past the phone's width, and the controls on screen under
 * 44px (the closed ☰ menu is off it).
 */
function phoneProblems() {
  // A small control may take a finger's area through an absolute ::before
  // (a switch, a thumbnail's delete): its box, grown by that overhang.
  function hitArea(control: HTMLElement, box: DOMRect) {
    const before = getComputedStyle(control, '::before')
    if (before.content === 'none' || before.position !== 'absolute') return box
    const overhang = (side: string) =>
      Math.max(0, -Number.parseFloat(side) || 0)
    return {
      width: box.width + overhang(before.left) + overhang(before.right),
      height: box.height + overhang(before.top) + overhang(before.bottom),
    }
  }
  const tooSmall: string[] = []
  for (const control of document.querySelectorAll<HTMLElement>(
    'button, a[href], [role="button"], [role="tab"], [role="switch"], [role="slider"], input[type="range"]',
  )) {
    const box = control.getBoundingClientRect()
    const { width, height } = hitArea(control, box)
    const shown =
      box.width > 0 &&
      box.height > 0 &&
      box.bottom > 0 &&
      box.top < window.innerHeight &&
      box.right > 0 &&
      box.left < window.innerWidth &&
      getComputedStyle(control).visibility !== 'hidden'
    // A link inside a sentence is exempt, as in WCAG's target size rule.
    const inSentence =
      control.tagName === 'A' &&
      getComputedStyle(control).display === 'inline' &&
      control.parentElement?.tagName === 'P'
    if (shown && !inSentence && (width < 43.5 || height < 43.5)) {
      const name =
        control.dataset.testid ??
        control.getAttribute('aria-label') ??
        control.textContent?.trim().slice(0, 30)
      tooSmall.push(`${name} ${Math.round(width)}x${Math.round(height)}`)
    }
  }
  return {
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    tooSmall,
  }
}

/** Nothing sticks out sideways, and every control on screen is a finger wide. */
export async function expectFitsThePhone(page: Page, where = page.url()) {
  const problems = await page.evaluate(phoneProblems)
  expect(
    problems.overflow,
    `${where}: nothing sticks out sideways`,
  ).toBeLessThanOrEqual(0)
  expect(problems.tooSmall, `${where}: every control is a finger wide`).toEqual(
    [],
  )
}
