import { usePage } from './PageContext'
import { Screenshot } from './Screenshot'
import type { ScreenshotName } from '../screenshots'

/** The screen of each chapter, in the order of the story's chapters. */
const CHAPTER_SCREENS: ScreenshotName[] = [
  'schedule-song',
  'songs-list',
  'phone-songs',
  'bible',
  'livestream',
]

/** How wide each screen shows in the frame: phones and the crop are narrower. */
const SIZES: Partial<Record<ScreenshotName, string>> = {
  'phone-songs': '(min-width: 768px) 280px, 60vw',
  livestream:
    '(min-width: 1248px) 600px, (min-width: 768px) 50vw, calc(100vw - 64px)',
}
const DESKTOP_SIZES =
  '(min-width: 1248px) 620px, (min-width: 768px) 52vw, calc(100vw - 64px)'

function ChapterScreen({ index, alt }: { index: number; alt: string }) {
  const name = CHAPTER_SCREENS[index]
  if (!name) throw new Error(`story chapter ${index} has no screenshot`)
  return (
    <Screenshot
      name={name}
      alt={alt}
      sizes={SIZES[name] ?? DESKTOP_SIZES}
      className={`story-shot story-shot-${name}`}
    />
  )
}

/**
 * One Sunday in order, from Saturday's program to the live stream. On wide
 * screens a sticky screen beside the chapters shows the one in the middle of
 * the window (src/client/story.ts); on phones each chapter has its own.
 */
export function ServiceStory() {
  const { story } = usePage().strings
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
            {story.chapters.map((chapter, index) => (
              <li
                key={chapter.title}
                className="story-chapter"
                data-chapter={index}
                data-active={index === 0 ? '' : undefined}
              >
                <p className="story-time tabular-nums">{chapter.time}</p>
                <h3 className="story-title">{chapter.title}</h3>
                <p className="body-text mt-2">{chapter.body}</p>
                <figure className="story-frame mt-6 md:hidden">
                  <ChapterScreen index={index} alt={chapter.alt} />
                </figure>
              </li>
            ))}
          </ol>
          <div className="hidden md:col-span-7 md:block">
            <div className="story-sticky">
              {story.chapters.map((chapter, index) => (
                <figure
                  key={chapter.title}
                  className="story-frame story-frame-stacked"
                  data-chapter-figure={index}
                  data-active={index === 0 ? '' : undefined}
                >
                  <ChapterScreen index={index} alt={chapter.alt} />
                </figure>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
