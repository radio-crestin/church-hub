export type AppStore = 'appStore' | 'playStore'

export interface Device {
  userAgent: string
  maxTouchPoints: number
  /** Inside the app itself (Tauri), which never offers itself. */
  insideApp: boolean
}

/**
 * The store this phone or tablet installs apps from; null on a computer
 * and inside the app.
 */
export function storeOfDevice(device: Device): AppStore | null {
  if (device.insideApp) return null
  if (/Android/i.test(device.userAgent)) return 'playStore'
  if (/iPhone|iPad|iPod/.test(device.userAgent)) return 'appStore'
  // iPadOS's Safari asks for computer pages, as a Mac with a touch screen.
  if (/Macintosh/.test(device.userAgent) && device.maxTouchPoints > 1) {
    return 'appStore'
  }
  return null
}
