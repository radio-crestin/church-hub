import {
  ChevronLeft,
  ChevronRight,
  MousePointerClick,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react'
import type { CSSProperties } from 'react'

import { stepProps } from './stepProps'
import { useSteps } from './useSteps'
import { fill } from '../../i18n/fill'
import { DEMO_URL } from '../../site'
import { stepMs } from '../../tour'
import { usePage } from '../PageContext'

/** The tour's chapters: one segment per step, the current one filling for its step's time. */
function Track() {
  const { tour } = usePage().strings.stage
  const steps = useSteps()
  return (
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
            style={
              { '--step-ms': `${stepMs(step.caption)}ms` } as CSSProperties
            }
          >
            <span className="tour-fill" />
          </button>
        </li>
      ))}
    </ol>
  )
}

/** What the scene shows now: the tour's step, or what to do with the real app. */
function Caption() {
  const { tour, demo } = usePage().strings.stage
  const steps = useSteps()
  return (
    <div className="tour-caption" aria-live="polite">
      {steps.map((step, index) => (
        <p key={step.screen} className="tour-caption-row" {...stepProps(index)}>
          <span className="tour-count tabular-nums">
            {fill(tour.step, { current: index + 1, total: steps.length })}
          </span>
          {step.caption}
        </p>
      ))}
      <p className="tour-caption-row" data-demo-caption="loading">
        {demo.loading}
      </p>
      <p className="tour-caption-row" data-demo-caption="ready">
        <strong className="demo-lead">{demo.readyLead}</strong> {demo.ready}
      </p>
    </div>
  )
}

/** The tour's play / pause, its labels switched by src/client/tour.ts. */
function PlayButton() {
  const { tour } = usePage().strings.stage
  return (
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
  )
}

/**
 * Like a video player: the caption, then play / pause, the chapters and the
 * steps. With the real app on (src/client/demo.ts) it says what to do with
 * it and offers the video tour instead.
 */
export function PlayerBar() {
  const { locale, strings } = usePage()
  const { tour, demo } = strings.stage
  return (
    <div className="tour-bar">
      <div className="tour-heading">
        <Caption />
        <p className="tour-keys">{tour.keys}</p>
      </div>
      <div className="tour-controls">
        <button type="button" className="tour-watch focus-ring" data-demo-watch>
          <span className="tour-watch-icon" aria-hidden="true">
            <Play size={10} strokeWidth={0} fill="currentColor" />
          </span>
          {demo.watch}
        </button>
        <PlayButton />
        <button
          type="button"
          className="tour-icon-button focus-ring"
          aria-label={tour.previous}
          data-tour-previous
        >
          <ChevronLeft size={18} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <Track />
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
        {/* The whole demo; on a wide screen the real app in the window (src/client/demo.ts). */}
        <a
          href={`${DEMO_URL}?lang=${locale}`}
          className="tour-try focus-ring"
          data-demo-start
          data-frame-title={demo.frame}
          data-screen-title={demo.screen}
        >
          <MousePointerClick size={16} strokeWidth={1.75} aria-hidden="true" />
          {demo.start}
        </a>
      </div>
    </div>
  )
}
