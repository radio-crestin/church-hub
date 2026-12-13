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

/** A 390 × 844 phone screen taken at 3x. */
const PHONE: ScreenshotSpec = { width: 1170, height: 2532, widths: [585, 1170] }

/**
 * The part of a laptop screen a story chapter is about, in the capture's
 * pixels (1440 × 900 at 2x), from the sidebar's edge.
 */
function laptopPart(
  x: number,
  y: number,
  width: number,
  height: number,
): ScreenshotSpec {
  return { width, height, widths: [640, 1280], crop: { x, y, width, height } }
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
  // The presentation and the idle screen beside it.
  program: laptopPart(480, 0, 2400, 1500),
  // The presentation running, its first song on the screen.
  'control-room-live': laptopPart(480, 0, 2400, 1760),
  // A line of lyrics typed without diacritics, and the songs it finds.
  'songs-search': laptopPart(496, 136, 1624, 1144),
  // The stage screen itself, 1920 × 1080.
  'stage-screen': DESKTOP,
  bible: DESKTOP,
  // The listeners' link and languages over the waiting transcript, in a
  // 1100 × 620 window at 2x, from the sidebar's edge.
  'live-translation': {
    width: 1736,
    height: 1240,
    widths: [640, 1280],
    crop: { x: 464, y: 0, width: 1736, height: 1240 },
  },
  // YouTube, OBS and the mixer over the scenes, the current one in red.
  'livestream-scenes': laptopPart(1080, 0, 1800, 744),
  // Taken at 3x on a 390 × 844 phone.
  'phone-songs': PHONE,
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
