import { usePage } from './PageContext'
import { CHAPTERS } from './story-scene/chapters'
import { StoryScene } from './story-scene/StoryScene'

/**
 * One church day in order, from Saturday's presentation to the songs sung on
 * Sunday, each moment on the devices it happens on. On wide screens a sticky
 * room beside the chapters shows the one in the middle of the window
 * (src/client/story.ts); on phones each chapter has its own.
 */
export function ServiceStory() {
  const { story } = usePage().strings
  if (story.chapters.length !== CHAPTERS.length)
    throw new Error(
      `the story has ${story.chapters.length} chapters but ${CHAPTERS.length} scenes`,
    )
  const chapters = story.chapters.map((words, index) => ({
    ...words,
    scene: CHAPTERS[index] as (typeof CHAPTERS)[number],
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
                key={chapter.scene.id}
                id={chapter.scene.id}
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
                {/* Beside the rail the sticky room shows it; screen readers
                    still read it here, after its chapter. */}
                <StoryScene
                  scene={chapter.scene}
                  screens={chapter.screens}
                  className="mt-6 md:sr-only"
                />
              </li>
            ))}
          </ol>
          <div className="hidden md:col-span-7 md:block" aria-hidden="true">
            <div className="story-sticky">
              {chapters.map((chapter, index) => (
                <StoryScene
                  key={chapter.scene.id}
                  scene={chapter.scene}
                  screens={chapter.screens}
                  className="story-room-stacked"
                  data-chapter-figure={index}
                  data-active={index === 0 ? '' : undefined}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
