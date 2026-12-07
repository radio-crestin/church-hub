import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'

import { HeroDownload } from './HeroDownload'
import { usePage } from './PageContext'
import { fill } from '../i18n/fill'

interface Slide {
  /** What the operator strip says is on screen. */
  caption: ReactNode
  content: ReactNode
}

function useSlides(): Slide[] {
  const { hero, stage } = usePage().strings
  return [
    {
      caption: <span className="text-fg">{stage.title.caption}</span>,
      content: (
        <div className="slide-title">
          <h1 id="hero-title">{hero.title}</h1>
          <p>{hero.subtitle}</p>
        </div>
      ),
    },
    {
      caption: (
        <>
          <span className="text-fg">{stage.song.caption}</span>
          <span className="text-fg-hint">{stage.song.title}</span>
          <span className="font-medium text-key">{stage.song.key}</span>
        </>
      ),
      content: (
        <p className="slide-lyrics">
          {stage.song.lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </p>
      ),
    },
    {
      caption: (
        <>
          <span className="text-fg">{stage.verse.caption}</span>
          <span className="text-fg-hint">{stage.verse.reference}</span>
        </>
      ),
      content: (
        <blockquote className="slide-verse">
          <cite>{stage.verse.reference}</cite>
          <p>{stage.verse.text}</p>
        </blockquote>
      ),
    },
    {
      caption: <span className="text-fg">{stage.announcement.caption}</span>,
      content: (
        <div className="slide-announcement">
          <p className="slide-announcement-title">{stage.announcement.title}</p>
          <p>{stage.announcement.text}</p>
        </div>
      ),
    },
  ]
}

function Keycap({ children }: { children: ReactNode }) {
  return (
    <span className="keycap" aria-hidden="true">
      {children}
    </span>
  )
}

/**
 * The first viewport: the church's screen, driven like the operator drives
 * it, with Previous / Next and the arrow keys (src/client/stage.ts). The
 * first slide carries the page's title. The big preview never gets a red
 * frame (DESIGN.md).
 */
export function ProjectorStage() {
  const { stage } = usePage().strings
  const slides = useSlides()
  const position = (current: number) =>
    fill(stage.position, { current, total: slides.length })
  return (
    <section
      aria-labelledby="hero-title"
      className="page-x pt-2 pb-16 md:pb-24"
    >
      <div className="stage-frame mx-auto" data-stage>
        <div
          id="stage-slides"
          className="stage"
          role="group"
          aria-roledescription="slideshow"
          aria-label={stage.label}
        >
          {slides.map((slide, index) => (
            <div
              key={index}
              className="slide"
              data-slide={index}
              data-active={index === 0 ? '' : undefined}
              // The title slide stays readable to screen readers throughout.
              aria-hidden={index === 0 ? undefined : true}
            >
              {slide.content}
            </div>
          ))}
        </div>
        <div className="stage-strip">
          <div className="stage-caption" aria-live="polite">
            {slides.map((slide, index) => (
              <p
                key={index}
                className="stage-caption-row"
                data-caption={index}
                data-active={index === 0 ? '' : undefined}
              >
                {slide.caption}
              </p>
            ))}
            <p
              className="tabular-nums text-fg-hint"
              data-position
              data-template={stage.position}
              data-total={slides.length}
            >
              {position(1)}
            </p>
          </div>
          <div className="stage-controls">
            <button
              type="button"
              className="button-secondary focus-ring"
              aria-controls="stage-slides"
              data-previous
            >
              <Keycap>
                <ArrowLeft size={12} strokeWidth={2} />
              </Keycap>
              {stage.previous}
            </button>
            <button
              type="button"
              className="button-secondary focus-ring"
              aria-controls="stage-slides"
              data-next
            >
              {stage.next}
              <Keycap>
                <ArrowRight size={12} strokeWidth={2} />
              </Keycap>
            </button>
          </div>
          <HeroDownload />
        </div>
      </div>
    </section>
  )
}
