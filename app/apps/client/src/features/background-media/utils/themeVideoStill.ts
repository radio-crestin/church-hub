const THEME_VIDEO = /(\/theme-backgrounds\/[a-z0-9-]+)\.mp4$/

/**
 * The URL of a built-in theme's video's still, which ships with the app
 * beside every one of them; null for any other file.
 */
export const themeVideoStill = (url: string): string | null =>
  THEME_VIDEO.test(url) ? url.replace(THEME_VIDEO, '$1.poster.jpg') : null
