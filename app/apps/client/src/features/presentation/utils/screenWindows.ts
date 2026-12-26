import { isMobile } from '~/config'
import { freeLabel, windowLabelsOf, windowsOf } from './displayWindows'
import { type Desk, readDesk } from './monitors'
import {
  closeNativeWindow,
  isTauri,
  openInBrowser,
  openInNativeWindow,
  opensDisplayWindows,
  screenUrl,
} from './openDisplayWindow'
import { planWindows } from './screenDisplays'
import type { Screen } from '../types'

/** Between two screens opening on their own, so they don't overwhelm the system. */
const OPEN_GAP_MS = 100

/**
 * Screens with their windows up, or up as soon as one of their displays is
 * back: the ones that follow the displays (`followDisplays`).
 */
const shownScreens = new Map<number, Screen>()

/**
 * Screens that name no display and lost the one they were on, with only the
 * control room's left: they wait for another rather than land on top of it.
 */
const waitingScreens = new Set<number>()

/**
 * Each screen's window changes run one after another, so two never open the
 * same window.
 */
const turns = new Map<number, Promise<unknown>>()

function inTurn<T>(screenId: number, change: () => Promise<T>): Promise<T> {
  const result = (turns.get(screenId) ?? Promise.resolve()).then(change)
  turns.set(
    screenId,
    result.catch(() => undefined),
  )
  return result
}

/**
 * Opens and closes a screen's windows so there is one on each of its displays
 * (`planWindows`), leaving those in place alone. Returns how many it opened.
 *
 * `focus` is the operator asking for the screen: it takes the keyboard, and
 * opens on the control room's own display when there is no other.
 */
async function arrangeWindows(
  screen: Screen,
  desk: Desk,
  focus = false,
): Promise<number> {
  shownScreens.set(screen.id, screen)
  const windows = await windowsOf(screen.id)
  const { close, open } = planWindows(windows, screen.monitorNames, desk)
  await Promise.all(close.map(({ label }) => closeNativeWindow(label)))

  const lostItsDisplay = close.length > 0 || waitingScreens.has(screen.id)
  if (open.includes(null) && lostItsDisplay && !focus) {
    waitingScreens.add(screen.id)
    return 0
  }
  waitingScreens.delete(screen.id)

  const labels = windows
    .filter((window) => !close.includes(window))
    .map(({ label }) => label)
  for (const monitor of open) {
    const label = freeLabel(screen.id, labels)
    labels.push(label)
    await openInNativeWindow(screen, label, monitor, {
      // The keyboard goes to one window: the first.
      focus: focus && labels.length === 1,
      // Closing one closes the screen: its displays always show the same.
      onClosedByHand: () => void closeDisplayWindow(screen.id),
      // At once, not at the next look: it may be covering the control room.
      onDisplayGone: () => void rearrangeWindows(screen.id),
    })
  }
  return open.length
}

/** Brings the windows of a screen that is up in line with the displays. */
async function rearrangeWindows(screenId: number): Promise<void> {
  await inTurn(screenId, async () => {
    const screen = shownScreens.get(screenId)
    if (screen) await arrangeWindows(screen, await readDesk())
  })
}

/** Another window of the app asking the main one to open a screen. */
export const OPEN_SCREEN_EVENT = 'open-screen-windows'

/**
 * Opens a screen's projection windows, one on each of its displays; those that
 * are away get theirs when they are back (`followDisplays`).
 *
 * The screen carries everything a window needs — the displays it belongs on,
 * whether it runs fullscreen, whether it floats above other windows — so each
 * is built at its final geometry instead of being nudged into place after it
 * is already on screen.
 *
 * Set `focus` to false to open without stealing focus from the control room
 * (used for auto-open on startup and auto-reopen after Escape).
 */
export async function openDisplayWindow(
  screen: Screen,
  openMode: 'native' | 'browser' = 'native',
  focus = true,
): Promise<void> {
  // biome-ignore lint/suspicious/noConsole: Critical debugging for Tauri window creation
  console.log(
    `[openDisplayWindow] Opening screen ${screen.id} in ${openMode} mode, isTauri: ${isTauri()}, fullscreen: ${screen.isFullscreen}, monitors: ${screen.monitorNames.join(', ') || 'auto'}, alwaysOnTop: ${screen.alwaysOnTop}, focus: ${focus}`,
  )
  if (openMode === 'browser' || !isTauri() || isMobile()) {
    await openInBrowser(screenUrl(screen.id))
    return
  }
  if (!opensDisplayWindows()) {
    const { emitTo } = await import('@tauri-apps/api/event')
    await emitTo('main', OPEN_SCREEN_EVENT, screen)
    return
  }
  await inTurn(screen.id, async () => {
    const alreadyUp = await windowLabelsOf(screen.id)
    await arrangeWindows(screen, await readDesk(), focus)
    await onWindows(alreadyUp, async (win, index) => {
      if (focus && index === 0) await win.setFocus()
      await win.setAlwaysOnTop(screen.alwaysOnTop)
    })
  })
}

/** Closes a screen's windows on all of its displays. */
export async function closeDisplayWindow(screenId: number): Promise<void> {
  if (!isTauri()) return
  await inTurn(screenId, async () => {
    shownScreens.delete(screenId)
    waitingScreens.delete(screenId)
    const labels = await windowLabelsOf(screenId)
    await Promise.all(labels.map(closeNativeWindow))
  })
}

type NativeWindow = import('@tauri-apps/api/webviewWindow').WebviewWindow

/** Does something to each of these windows that is still open. */
async function onWindows(
  labels: string[],
  change: (win: NativeWindow, index: number) => Promise<void>,
): Promise<void> {
  const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow')
  await Promise.all(
    labels.map(async (label, index) => {
      const win = await WebviewWindow.getByLabel(label)
      if (win) await change(win, index)
    }),
  )
}

/** Keeps a screen's open windows above the others, or lets them go below. */
export async function setDisplayAlwaysOnTop(
  screenId: number,
  alwaysOnTop: boolean,
): Promise<void> {
  if (!isTauri()) return
  await onWindows(await windowLabelsOf(screenId), (win) =>
    win.setAlwaysOnTop(alwaysOnTop),
  )
}

/**
 * Opens the screens the operator wants up as soon as the app launches.
 *
 * `isActive` alone used to decide this, which meant the startup set was
 * whatever happened to be open last. `openOnStartup` makes it an explicit,
 * per-screen choice: turn it off and the window stays closed at launch, yet
 * `reopenMissingActiveScreens` still brings it up the moment something is
 * presented — after which it behaves like every other screen.
 */
export async function openAllActiveScreens(screens: Screen[]): Promise<void> {
  const activeScreens = screens.filter((s) => s.isActive && s.openOnStartup)

  for (const screen of activeScreens) {
    // Always use 'native' mode (matching ScreenManager behavior).
    // focus: false keeps the control room focused during startup.
    await openDisplayWindow(screen, 'native', false)
    await new Promise((resolve) => setTimeout(resolve, OPEN_GAP_MS))
  }
}

/**
 * Reopens active screen windows that the user manually closed (e.g. clicked X).
 * `screen.isActive` stays true on manual close, so when presentation state
 * changes we re-check and respawn any missing windows. Resolves to how many
 * it opened.
 */
export async function reopenMissingActiveScreens(
  screens: Screen[],
): Promise<number> {
  if (!isTauri()) return 0

  let reopened = 0
  for (const screen of screens.filter((s) => s.isActive)) {
    // focus: false so the user keeps interacting with the control room
    // while a closed display window auto-reopens behind the scenes.
    const opened = await inTurn(screen.id, async () => {
      const windows = await windowLabelsOf(screen.id)
      if (windows.length >= Math.max(1, screen.monitorNames.length)) return 0
      return arrangeWindows(screen, await readDesk())
    })
    if (opened === 0) continue
    reopened += opened
    await new Promise((resolve) => setTimeout(resolve, OPEN_GAP_MS))
  }
  return reopened
}

/**
 * Moves the screens that are up with the displays: the window of one that was
 * unplugged closes, and one that is back (or newly chosen) gets its window.
 * The others are left alone.
 */
export async function followDisplays(screens: Screen[]): Promise<void> {
  if (!isTauri()) return
  const desk = await readDesk()
  await Promise.all(
    screens
      .filter((screen) => screen.isActive)
      .map((screen) =>
        inTurn(screen.id, async () => {
          const isUp =
            shownScreens.has(screen.id) ||
            (await windowLabelsOf(screen.id)).length > 0
          if (isUp) await arrangeWindows(screen, desk)
        }),
      ),
  )
}
