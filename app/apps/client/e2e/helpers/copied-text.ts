import type { Page } from '@playwright/test'

/**
 * What was copied last, its lines ended as a page ends them: Windows' own
 * clipboard ends each with \r\n. The page needs the right to read it.
 */
export const copiedText = (page: Page) =>
  page.evaluate(async () =>
    (await navigator.clipboard.readText()).replaceAll('\r\n', '\n'),
  )
