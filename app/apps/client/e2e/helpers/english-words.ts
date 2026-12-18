import type { Locator } from '@playwright/test'

/**
 * Everyday English words that never appear in a Romanian screen: one of them
 * shown in Romanian is a string left untranslated (or a server's English).
 * Names a test gives its own data should avoid them.
 */
const ENGLISH =
  /\b(the|and|with|of|to|for|this|that|nothing|nobody|add|remove|save|cancel|undo|who|what|plugged|input|inputs|channel|loading|reading|people|bands|songs|search)\b/gi

/**
 * The English words a locator shows, each once, lower case. Text marked
 * `lang="en"` (a datasheet's own note) is English on purpose and skipped.
 */
export async function englishWordsIn(locator: Locator): Promise<string[]> {
  const text = await locator.evaluate((root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    const shown: string[] = []
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement
      if (!parent || parent.closest('[lang="en"]')) continue
      if (!parent.checkVisibility()) continue
      shown.push(node.textContent ?? '')
    }
    return shown.join(' ')
  })
  return [...new Set((text.match(ENGLISH) ?? []).map((w) => w.toLowerCase()))]
}
