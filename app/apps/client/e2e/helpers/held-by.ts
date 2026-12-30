import type { Page } from '@playwright/test'

/**
 * All that `root` holds, seen or not: each piece of text, picture and video,
 * the clock's time aside. A slide left behind shows up here twice.
 */
export function heldBy(page: Page, root: string): Promise<string[]> {
  return page.locator(root).evaluate((element) => {
    const held: string[] = []
    const nodes = document.createTreeWalker(element)
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
      if (node instanceof Element) {
        const media = node.matches('img, video, canvas, iframe')
        const src = node.getAttribute('src')
        if (media) held.push(`${node.tagName} ${src}`)
      } else if (node.textContent?.trim()) {
        const text = node.textContent.trim()
        held.push(text.replace(/^\d{1,2}:\d{2}(:\d{2})?$/, 'the clock'))
      }
    }
    return held.sort()
  })
}
