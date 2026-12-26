import type { PlacedWindow } from './screenDisplays'

/**
 * A screen's windows, one on each of its displays: `display-3`, `display-3-2`,
 * … The number tells them apart, never which display they are on: a window can
 * be dragged to another.
 */
const labelOf = (screenId: number, number: number) =>
  number === 1 ? `display-${screenId}` : `display-${screenId}-${number}`

/** A window's number among its screen's, or null when it is not one of them. */
function numberOf(label: string, screenId: number): number | null {
  const first = labelOf(screenId, 1)
  if (label === first) return 1
  return label.startsWith(`${first}-`)
    ? Number(label.slice(first.length + 1)) || null
    : null
}

/** The first label none of these windows has. */
export function freeLabel(screenId: number, taken: string[]): string {
  let number = 1
  while (taken.includes(labelOf(screenId, number))) number++
  return labelOf(screenId, number)
}

/** The labels of a screen's open windows, the leading one first. */
export async function windowLabelsOf(screenId: number): Promise<string[]> {
  const { getAllWebviewWindows } = await import('@tauri-apps/api/webviewWindow')
  return (await getAllWebviewWindows())
    .flatMap(({ label }) => {
      const number = numberOf(label, screenId)
      return number === null ? [] : { label, number }
    })
    .sort((a, b) => a.number - b.number)
    .map(({ label }) => label)
}

/**
 * The display each window was put on, by label. Kept for the session, so it
 * outlives a reload of the control window as the windows themselves do.
 */
const PLACES_KEY = 'display-window-places'

function readPlaces(): Record<string, string | null> {
  return JSON.parse(sessionStorage.getItem(PLACES_KEY) ?? '{}')
}

function writePlaces(places: Record<string, string | null>): void {
  sessionStorage.setItem(PLACES_KEY, JSON.stringify(places))
}

/** Notes the display a window is on; null when nobody chose one for it. */
export function setWindowPlace(label: string, monitorName: string | null) {
  writePlaces({ ...readPlaces(), [label]: monitorName })
}

/** Forgets a window that Church Hub is closing. */
export function forgetWindowPlace(label: string): void {
  const { [label]: _closed, ...others } = readPlaces()
  writePlaces(others)
}

/** The display a window is on, or undefined once it is closed or closing. */
export function windowPlace(label: string): string | null | undefined {
  return readPlaces()[label]
}

/** A screen's open windows with the display each is on, the leading one first. */
export async function windowsOf(screenId: number): Promise<PlacedWindow[]> {
  return (await windowLabelsOf(screenId)).map((label) => ({
    label,
    monitorName: windowPlace(label) ?? null,
  }))
}
