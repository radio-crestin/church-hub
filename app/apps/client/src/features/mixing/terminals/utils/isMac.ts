/** A Mac (or an iPad) keyboard: Cmd is the shortcut key, and Ctrl stays the terminal's. */
export const isMac = () =>
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
