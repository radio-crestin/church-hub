import type { KeptPage } from '../types'

/** Whether a page left holds text the user didn't save. */
export const holdsText = (page: KeptPage): boolean =>
  page.hasUnsavedEditor || Boolean(page.text?.hasUnsaved())
