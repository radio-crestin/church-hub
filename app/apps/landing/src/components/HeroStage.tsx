import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'

import { usePage } from './PageContext'
import { Screenshot } from './Screenshot'
import { fill } from '../i18n/fill'

interface Slide {
  /** What the live card says is on screen. */
  caption: ReactNode
  content: ReactNode
}

function useSlides(): Slide[] {
  const { stage } = usePage().strings
  return [
    {
      caption: (
        <>
          <span className="font-medium text-fg">{stage.song.title}</span>
          <span className="text-fg-hint">{stage.song.caption}</span>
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
          <span className="font-medium text-fg">{stage.verse.reference}</span>
          <span className="text-fg-hint">{stage.verse.caption}</span>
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
      caption: (
        <>
          <span className="font-medium text-fg">
            {stage.announcement.title}
          </span>
          <span className="text-fg-hint">{stage.announcement.caption}</span>
        </>
      ),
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
 * The app's live card at hero scale: the slide on the projector, red-outlined
 * as in the sidebar (DESIGN.md), what it is, and Previous / Next, driven by
 * the buttons and the arrow keys (src/client/stage.ts).
 */
function LiveCard() {
  const { stage } = usePage().strings
  const slides = useSlides()
  return (
    <div className="live-card" data-stage>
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
            aria-hidden={index !== 0}
          >
            {slide.content}
          </div>
        ))}
      </div>
      <div className="live-card-body">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <div aria-live="polite" className="min-w-0">
            {slides.map((slide, index) => (
              <p
                key={index}
                className="live-caption"
                data-caption={index}
                data-active={index === 0 ? '' : undefined}
              >
                {slide.caption}
              </p>
            ))}
          </div>
          <p
            className="shrink-0 text-fg-hint tabular-nums"
            data-position
            data-template={stage.position}
          >
            {fill(stage.position, { current: 1, total: slides.length })}
          </p>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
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
            className="button-primary focus-ring h-9 text-sm"
            aria-controls="stage-slides"
            data-next
          >
            {stage.next}
            <Keycap>
              <ArrowRight size={12} strokeWidth={2} />
            </Keycap>
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * The app mark scaled into a slab: the operator's window on the brand blue,
 * and the live card floating out of it with the church's screen.
 */
export function HeroStage() {
  const { stage } = usePage().strings
  return (
    <div className="mx-auto mt-8 max-w-[76rem] md:mt-10">
      <div className="hero-slab">
        {/* Clips the window where it runs off the slab; the live card is free to rise out of it. */}
        <div className="hero-window-clip">
          <figure className="hero-window">
            <Screenshot
              name="app-slide-1"
              alt={stage.alt}
              eager
              sizes="(min-width: 1248px) 975px, (min-width: 768px) 80vw, calc(100vw - 64px)"
            />
          </figure>
        </div>
        <LiveCard />
      </div>
    </div>
  )
}
