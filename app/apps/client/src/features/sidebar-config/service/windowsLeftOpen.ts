import { emitTo, listen, type UnlistenFn } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'

import { createLogger } from '~/utils/logger'
import { getPageWindow, openPageInNativeWindow } from './pageWindowManager'

const logger = createLogger('app:pageWindow')

/** This device's list of page windows to open again when the desktop app starts. */
const LEFT_OPEN_KEY = 'page-windows-left-open'

const MAIN = 'main'
/** Another window of the app asking the main one to open a page's. */
const OPEN_PAGE_EVENT = 'open-page-window'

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
  localStorage.setItem(LEFT_OPEN_KEY, JSON.stringify(windows))

const without = (pageId: string) =>
  windowsLeftOpen().filter((page) => page.pageId !== pageId)

/** Forgets the window once someone closes it. Leaving the app closes it unseen, so it stays on the list. */
async function forgetWhenClosed(pageId: string): Promise<void> {
  const page = await getPageWindow(pageId)
  await page?.once('tauri://destroyed', () => saveWindows(without(pageId)))
}

/**
 * Opens a page in a window of the desktop app that comes back when the app
 * starts again, until someone closes it. Another window asks the main one
 * for it: the shell lets only that one open windows.
 */
export async function openLastingWindow({
  pageId,
  label,
  to,
}: WindowLeftOpen): Promise<void> {
  if (getCurrentWindow().label !== MAIN) {
    await emitTo(MAIN, OPEN_PAGE_EVENT, { pageId, label, to })
    return
  }
  await openPageInNativeWindow(pageId, label, to)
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

/** The main window's: opens what the app's other windows ask for. Resolves to what stops it. */
export const openAskedWindows = (): Promise<UnlistenFn> =>
  listen<WindowLeftOpen>(OPEN_PAGE_EVENT, ({ payload }) => {
    // Only a page of the app: anything else could change the address it opens.
    if (!payload.to.startsWith('/')) return
    openLastingWindow(payload).catch((error) =>
      logger.error(
        `Opening ${payload.pageId} for another window failed`,
        error,
      ),
    )
  })
