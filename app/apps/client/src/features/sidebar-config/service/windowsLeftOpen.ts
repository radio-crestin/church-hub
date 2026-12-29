import { createLogger } from '~/utils/logger'
import { saveShared } from '~/utils/sharedStorage'
import { getPageWindow, openPageInNativeWindow } from './pageWindowManager'

const logger = createLogger('app:pageWindow')

/** This device's list of page windows to open again when the desktop app starts. */
const LEFT_OPEN_KEY = 'page-windows-left-open'

export interface WindowLeftOpen {
  pageId: string
  label: string
  to: string
}

function windowsLeftOpen(): WindowLeftOpen[] {
  try {
    const stored = JSON.parse(localStorage.getItem(LEFT_OPEN_KEY) ?? '[]')
    return Array.isArray(stored) ? stored : []
  } catch (error) {
    logger.warn('Reading the windows left open failed', error)
    return []
  }
}

const saveWindows = (windows: WindowLeftOpen[]) =>
  saveShared(LEFT_OPEN_KEY, JSON.stringify(windows))

const without = (pageId: string) =>
  windowsLeftOpen().filter((page) => page.pageId !== pageId)

/** Forgets the window once someone closes it. Leaving the app closes it unseen, so it stays on the list. */
async function forgetWhenClosed(pageId: string): Promise<void> {
  const page = await getPageWindow(pageId)
  await page?.once('tauri://destroyed', () => saveWindows(without(pageId)))
}

/** Remembers a page's window, open now, until someone closes it: it comes back when the app starts again. */
export async function keepWindowOnRestart({
  pageId,
  label,
  to,
}: WindowLeftOpen): Promise<void> {
  if (!(await getPageWindow(pageId))) return
  saveWindows([...without(pageId), { pageId, label, to }])
  await forgetWhenClosed(pageId)
}

/** Opens the windows left open when the app was last closed. One still open (the main window was only reloaded) is left where it is. */
export async function reopenWindowsLeftOpen(): Promise<void> {
  for (const { pageId, label, to } of windowsLeftOpen()) {
    if (!(await getPageWindow(pageId))) {
      logger.debug(`Opening ${pageId} again, as it was left`)
      await openPageInNativeWindow(pageId, label, to)
    }
    await forgetWhenClosed(pageId)
  }
}
