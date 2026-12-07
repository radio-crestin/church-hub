/**
 * The app screenshots the page shows. Each is taken from a running build in
 * both themes and both languages (app/apps/client/scripts/readme-screenshots.ts),
 * then optimised by scripts/optimizeScreenshots.ts into
 * src/assets/screenshots/<locale>/<name>-<theme>-<width>.<avif|webp>.
 */
export interface ScreenshotSpec {
  /** The optimised image's full size, in pixels. */
  width: number
  height: number
  /** The widths it is encoded at, for srcset. */
  widths: number[]
  /** The part of the capture kept, when not all of it. */
  crop?: { x: number; y: number; width: number; height: number }
}

const DESKTOP: ScreenshotSpec = {
  width: 1920,
  height: 1080,
  widths: [640, 960, 1920],
}

/** The hero's laptop: a 1440 × 900 screen taken at 2x, one per live slide. */
const LAPTOP: ScreenshotSpec = {
  width: 2880,
  height: 1800,
  widths: [960, 1440, 2160],
}

export const SCREENSHOTS = {
  'app-songs': LAPTOP,
  'app-search': LAPTOP,
  'app-slide-0': LAPTOP,
  'app-slide-1': LAPTOP,
  'app-slide-2': LAPTOP,
  'app-slide-3': LAPTOP,
  'app-bible': LAPTOP,
  'app-live': LAPTOP,
  'songs-list': DESKTOP,
  bible: DESKTOP,
  'schedule-song': DESKTOP,
  // The OBS and mixer settings over the scenes, the current one in red;
  // the rest of the page is empty.
  livestream: {
    width: 830,
    height: 240,
    widths: [415, 830],
    crop: { x: 656, y: 60, width: 830, height: 240 },
  },
  // Taken at 3x on a 390 × 844 phone.
  'phone-songs': { width: 1170, height: 2532, widths: [585, 1170] },
} satisfies Record<string, ScreenshotSpec>

export type ScreenshotName = keyof typeof SCREENSHOTS

export const THEMES = ['light', 'dark'] as const
export const FORMATS = ['avif', 'webp'] as const

export function screenshotPath(
  locale: string,
  name: ScreenshotName,
  theme: (typeof THEMES)[number],
  width: number,
  format: (typeof FORMATS)[number],
) {
  return `screenshots/${locale}/${name}-${theme}-${width}.${format}`
}
