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

/** The hero's app window: a 1440 × 900 screen taken at 2x, one per step. */
const LAPTOP: ScreenshotSpec = {
  width: 2880,
  height: 1800,
  widths: [960, 1440, 2160],
}

/** A 390 × 844 phone screen taken at 3x. */
const PHONE: ScreenshotSpec = { width: 1170, height: 2532, widths: [585, 1170] }

/**
 * The part of the church computer's window a story chapter shows close up,
 * in its CSS pixels: the window is 1024 × 640, taken at 2x.
 */
function windowPart(
  x: number,
  y: number,
  width: number,
  height: number,
): ScreenshotSpec {
  return {
    width: width * 2,
    height: height * 2,
    widths: [800, 1600],
    crop: { x: x * 2, y: y * 2, width: width * 2, height: height * 2 },
  }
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
  // The church day (ServiceStory.tsx), in its order.
  // The presentation, its songs with their keys.
  program: windowPart(0, 0, 800, 560),
  // Taken at 3x on a 390 × 844 phone.
  'phone-songs': PHONE,
  // The presentation running, its first verse live.
  'control-room-live': windowPart(0, 0, 800, 560),
  // A line of lyrics typed without diacritics, and the songs it finds.
  'songs-search': windowPart(0, 0, 800, 560),
  // The stage screen itself, 1920 × 1080.
  'stage-screen': DESKTOP,
  // John 3:16 searched, and live.
  'bible-search': windowPart(0, 0, 800, 560),
  // The listeners' link and the languages, before the sermon.
  'live-translation': windowPart(0, 0, 800, 560),
  // A guest's phone on the listeners' page, the sermon in English.
  listener: PHONE,
  // The service's scenes, the verse's the current one.
  'livestream-scenes': windowPart(224, 264, 800, 184),
  // The songs shown today, each with its key, on a musician's phone.
  'songs-sung': PHONE,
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
