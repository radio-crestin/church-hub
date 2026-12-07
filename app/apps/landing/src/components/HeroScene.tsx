import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  MousePointer2,
  MousePointerClick,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react'
import type { CSSProperties } from 'react'

import { usePage } from './PageContext'
import { Screenshot } from './Screenshot'
import { fill } from '../i18n/fill'
import { DEMO_URL } from '../site'
import { PHONE_CURSOR, type ProjectedSlide, STEP_MS, TOUR_STEPS } from '../tour'

/** The `data-step` attributes the player (src/client/tour.ts) switches. */
function stepProps(index: number) {
  return {
    'data-step': index,
    'data-active': index === 0 ? '' : undefined,
    'aria-hidden': index !== 0,
  }
}

function useSteps() {
  const { stage } = usePage().strings
  if (stage.steps.length !== TOUR_STEPS.length) {
    throw new Error('stage.steps and TOUR_STEPS must list the same steps')
  }
  return TOUR_STEPS.map((step, index) => ({
    ...step,
    ...(stage.steps[index] as (typeof stage.steps)[number]),
  }))
}

const cursorStyle = ({ x, y }: { x: number; y: number }) =>
  ({ '--x': `${x * 100}%`, '--y': `${y * 100}%` }) as CSSProperties

/** The church computer: the real app at each step, and where the operator clicks. */
function Laptop() {
  const { stage } = usePage().strings
  const steps = useSteps()
  return (
    <figure className="scene-laptop">
      <div className="laptop">
        <div className="laptop-lid">
          <div className="laptop-screen" data-tour-surface>
            {steps.map((step, index) => (
              <div
                key={step.screen}
                className="app-state"
                {...stepProps(index)}
              >
                <Screenshot
                  name={step.screen}
                  alt={step.alt}
                  eager={index === 0}
                  sizes="(min-width: 1248px) 700px, (min-width: 1024px) 56vw, calc(100vw - 48px)"
                  className="h-full w-full"
                />
              </div>
            ))}
            {steps.map((step, index) => (
              <span
                key={step.screen}
                className="tour-cursor"
                style={cursorStyle(step.cursor)}
                aria-hidden="true"
                data-cursor-step={index}
                data-active={index === 0 ? '' : undefined}
              >
                <MousePointer2 size={22} strokeWidth={1.5} />
                <span className="tour-click" />
              </span>
            ))}
            {steps.map(
              (step, index) =>
                step.phone && (
                  <figure
                    key={step.screen}
                    className="tour-phone"
                    {...stepProps(index)}
                  >
                    <Screenshot
                      name="phone-songs"
                      alt={stage.tour.phoneAlt}
                      sizes="160px"
                      className="h-auto w-full"
                    />
                    <span
                      className="tour-cursor tour-cursor-tap"
                      style={cursorStyle(PHONE_CURSOR)}
                      aria-hidden="true"
                    >
                      <span className="tour-click" />
                    </span>
                  </figure>
                ),
            )}
            <div className="demo-loading" aria-hidden="true">
              <span className="demo-spinner" />
            </div>
          </div>
        </div>
        <div className="laptop-base" aria-hidden="true" />
      </div>
      <figcaption className="scene-caption">{stage.laptop}</figcaption>
    </figure>
  )
}

/** One slide as the app's projection renders it: black, white Fira Sans. */
function ProjectedContent({ slide }: { slide: ProjectedSlide }) {
  const { stage } = usePage().strings
  if (slide === null) return null
  if (slide === 'bible') {
    return (
      <>
        <p className="slide-key">{stage.bible.reference}</p>
        <p className="slide-text">{stage.bible.text}</p>
      </>
    )
  }
  return (
    <>
      {slide === 'verse1' && (
        <p className="slide-key">{stage.song.keyOnSlide}</p>
      )}
      <p className="slide-lyrics">
        {stage.slides[slide].map((line) => (
          <span key={line}>{line}</span>
        ))}
      </p>
    </>
  )
}

/** The room: a projector on the ceiling and the screen the church reads. */
function ProjectionScreen() {
  const { stage } = usePage().strings
  const steps = useSteps()
  return (
    <figure className="scene-room">
      <div className="projector" aria-hidden="true">
        <span className="projector-lens" />
      </div>
      <div className="beam" aria-hidden="true" />
      <div className="projection-screen">
        <div className="stage" role="img" aria-label={stage.screen}>
          {steps.map((step, index) => (
            <div key={step.screen} className="slide" {...stepProps(index)}>
              <ProjectedContent slide={step.slide} />
            </div>
          ))}
        </div>
      </div>
      <figcaption className="scene-caption">{stage.screen}</figcaption>
    </figure>
  )
}

/** Like a video player: play / pause, steps, chapters, captions. */
function PlayerBar() {
  const { locale, strings } = usePage()
  const { tour, demo } = strings.stage
  const steps = useSteps()
  const total = steps.length
  return (
    <div className="tour-bar">
      <div className="tour-caption" aria-live="polite">
        {steps.map((step, index) => (
          <p
            key={step.screen}
            className="tour-caption-row"
            {...stepProps(index)}
          >
            <span className="tour-count tabular-nums">
              {fill(tour.step, { current: index + 1, total })}
            </span>
            {step.caption}
          </p>
        ))}
        <p className="tour-caption-row" data-demo-caption="loading">
          {demo.loading}
        </p>
        <p className="tour-caption-row" data-demo-caption="ready">
          {demo.ready}
        </p>
      </div>
      <div className="tour-controls">
        <button
          type="button"
          className="tour-play focus-ring"
          data-tour-play
          data-label-play={tour.play}
          data-label-pause={tour.pause}
          data-label-resume={tour.resume}
          data-label-replay={tour.replay}
        >
          <Play
            size={16}
            strokeWidth={2}
            aria-hidden="true"
            className="tour-icon-play"
          />
          <Pause
            size={16}
            strokeWidth={2}
            aria-hidden="true"
            className="tour-icon-pause"
          />
          <span data-tour-play-label>{tour.play}</span>
        </button>
        <button
          type="button"
          className="tour-icon-button focus-ring"
          aria-label={tour.previous}
          data-tour-previous
        >
          <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <ol className="tour-track" aria-label={tour.label}>
          {steps.map((step, index) => (
            <li key={step.screen}>
              <button
                type="button"
                className="tour-chapter focus-ring"
                aria-label={fill(tour.goTo, {
                  current: index + 1,
                  caption: step.caption,
                })}
                data-tour-goto={index}
              >
                <span className="tour-fill" />
              </button>
            </li>
          ))}
        </ol>
        <button
          type="button"
          className="tour-icon-button focus-ring"
          aria-label={tour.next}
          data-tour-next
        >
          <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="tour-icon-button focus-ring"
          aria-label={tour.restart}
          data-tour-restart
        >
          <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
        {/* A link to the whole demo; on a wide screen it opens in the laptop (src/client/demo.ts). */}
        <a
          href={`${DEMO_URL}?lang=${locale}`}
          className="tour-try focus-ring"
          data-demo-start
          data-label-start={demo.start}
          data-label-back={demo.back}
          data-frame-title={demo.frame}
          data-screen-title={demo.screen}
        >
          <MousePointerClick
            size={16}
            strokeWidth={1.75}
            aria-hidden="true"
            className="tour-try-icon"
          />
          <ArrowLeft
            size={16}
            strokeWidth={1.75}
            aria-hidden="true"
            className="tour-try-back"
          />
          <span data-demo-label>{demo.start}</span>
        </a>
      </div>
      <p className="tour-keys">{tour.keys}</p>
    </div>
  )
}

/**
 * The hero's proof, as a guided player in a dim room: the real app on the
 * church computer and the screen the projector throws it on, step by step,
 * with a caption under each. It plays on its own (src/client/tour.ts); the
 * visitor can pause, step, jump to a chapter, or take over.
 */
export function HeroScene() {
  const { stage } = usePage().strings
  return (
    <div className="mx-auto mt-10 max-w-[76rem] md:mt-12">
      <section
        className="scene"
        aria-label={stage.tour.label}
        data-tour
        data-total={TOUR_STEPS.length}
        data-playing="false"
        style={{ '--step-ms': `${STEP_MS}ms` } as CSSProperties}
      >
        <div className="scene-stage">
          <Laptop />
          <ProjectionScreen />
        </div>
        <PlayerBar />
      </section>
    </div>
  )
}
