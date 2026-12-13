import type { CSSProperties } from 'react'

import { usePage } from './PageContext'
import { Screenshot } from './Screenshot'
import type { ScreenshotName } from '../screenshots'

/**
 * The day's chapters, in the order of story.chapters: each one's anchor (the
 * header's Product menu links some, src/components/nav/navGroups.ts) and
 * its screen.
 */
const CHAPTERS: { id: string; screen: ScreenshotName }[] = [
  { id: 'story-programs', screen: 'program' },
  { id: 'story-phones', screen: 'phone-songs' },
  { id: 'story-screens', screen: 'control-room-live' },
  { id: 'story-songs', screen: 'songs-search' },
  { id: 'story-stage', screen: 'stage-screen' },
  { id: 'story-bible', screen: 'bible' },
  { id: 'story-translation', screen: 'live-translation' },
  { id: 'story-live', screen: 'livestream-scenes' },
  { id: 'story-history', screen: 'songs-sung' },
]

/**
 * A desktop screen is shown through a window onto the part the chapter is
 * about, so it reads at the frame's size: `zoom` is the image's width in the
 * window, `x` and `y` move it (share of the image), `ratio` is the window's.
 */
interface Zoom {
  zoom: number
  x: number
  y: number
  ratio: number
}

/** Screens taken on a phone: shown narrow, with the phone's rounding. */
const PHONE_SCREENS: ScreenshotName[] = ['phone-songs', 'songs-sung']

const ZOOMS: Partial<Record<ScreenshotName, Zoom>> = {
  // The search, the highlighted verse and the slide.
  bible: { zoom: 1.6, x: -0.115, y: 0, ratio: 16 / 11 },
}

function ChapterScreen({ name, alt }: { name: ScreenshotName; alt: string }) {
  const zoom = ZOOMS[name]
  if (!zoom) {
    const isPhone = PHONE_SCREENS.includes(name)
    return (
      <Screenshot
        name={name}
        alt={alt}
        sizes={
          isPhone
            ? '(min-width: 768px) 280px, 60vw'
            : '(min-width: 1248px) 620px, (min-width: 768px) 52vw, calc(100vw - 64px)'
        }
        className={`story-shot${isPhone ? ' story-shot-phone' : ''}`}
      />
    )
  }
  return (
    <div
      className="story-window"
      style={
        {
          '--zoom': `${zoom.zoom * 100}%`,
          '--x': `${zoom.x * 100}%`,
          '--y': `${zoom.y * 100}%`,
          aspectRatio: zoom.ratio,
        } as CSSProperties
      }
    >
      <Screenshot
        name={name}
        alt={alt}
        sizes={`(min-width: 1248px) ${Math.round(620 * zoom.zoom)}px, (min-width: 768px) ${Math.round(52 * zoom.zoom)}vw, ${Math.round(100 * zoom.zoom)}vw`}
        className="story-window-shot"
      />
    </div>
  )
}

/**
 * One church day in order, from Saturday's presentation to the songs sung on
 * Sunday. On wide screens a sticky screen beside the chapters shows the one
 * in the middle of the window (src/client/story.ts); on phones each chapter
 * has its own.
 */
export function ServiceStory() {
  const { story } = usePage().strings
  if (story.chapters.length !== CHAPTERS.length)
    throw new Error(
      `the story has ${story.chapters.length} chapters but ${CHAPTERS.length} screens`,
    )
  const chapters = story.chapters.map((words, index) => ({
    ...words,
    ...CHAPTERS[index],
  }))
  return (
    <section
      id="features"
      aria-labelledby="story-title"
      className="section page-x scroll-mt-16"
    >
      <div className="mx-auto max-w-[76rem]">
        <div className="max-w-[44rem]">
          <h2 id="story-title" className="heading-2">
            {story.title}
          </h2>
          <p className="body-text mt-4">{story.body}</p>
        </div>
        <div className="mt-12 md:mt-16 md:grid md:grid-cols-12 md:gap-12">
          <ol className="story-rail md:col-span-5">
            {chapters.map((chapter, index) => (
              <li
                key={chapter.id}
                id={chapter.id}
                className="story-chapter scroll-mt-24"
                data-chapter={index}
                data-active={index === 0 ? '' : undefined}
              >
                <h3 className="story-title">
                  <span className="story-time tabular-nums">
                    {chapter.time}
                  </span>{' '}
                  {chapter.title}
                </h3>
                <p className="body-text mt-2">{chapter.body}</p>
                {/* Beside the rail the sticky screen shows it; screen readers
                    still read it here, after its chapter. */}
                <figure className="story-frame mt-6 md:sr-only">
                  <ChapterScreen name={chapter.screen} alt={chapter.alt} />
                </figure>
              </li>
            ))}
          </ol>
          <div className="hidden md:col-span-7 md:block" aria-hidden="true">
            <div className="story-sticky">
              {chapters.map((chapter, index) => (
                <figure
                  key={chapter.id}
                  className="story-frame story-frame-stacked"
                  data-chapter-figure={index}
                  data-active={index === 0 ? '' : undefined}
                >
                  <ChapterScreen name={chapter.screen} alt={chapter.alt} />
                </figure>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
