import { createPointer, type Point, wait } from './pointer'
import { POINTER_REST } from '../tour'

/**
 * The hero's guided player (src/components/hero-scene/). In the tour's mode
 * (`data-mode="tour"`) it plays on its own once it is on screen: each step's
 * fill runs for its --step-ms and its end moves to the next step. Playing,
 * a step acts like a person at the computer: its caption first, then the
 * pointer reaches and clicks (or the phone is tapped), and only then do the
 * window, the church's screen and the phone show what that did. The visitor
 * pauses, steps, jumps to a chapter or restarts; clicking the app or the
 * screen hands them control. It waits while off screen or in a hidden tab,
 * and never starts by itself under prefers-reduced-motion, nor in the real
 * app's mode (src/client/demo.ts), which drives it through what it returns.
 */
type State = 'idle' | 'playing' | 'paused' | 'ended'

export interface Tour {
  show: (index: number) => void
  play: () => void
  pause: () => void
  /** From the first step, the pointer coming in from the middle of the app. */
  restart: () => void
}

/** How long after the phone comes in its Next is tapped (the ring's delay in hero-scene.css). */
const TAP_MS = 700
/** Between the pointer landing and its click. */
const AIM_MS = 110

function mark(elements: HTMLElement[], index: number) {
  for (const element of elements) {
    const active = Number(element.dataset.step) === index
    element.toggleAttribute('data-active', active)
    element.setAttribute('aria-hidden', String(!active))
  }
}

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  )
}

export function setUpTour(): Tour | undefined {
  const found = document.querySelector<HTMLElement>('[data-tour]')
  if (!found) return undefined
  const tour: HTMLElement = found
  const total = Number(tour.dataset.total)
  const chapters = [
    ...tour.querySelectorAll<HTMLButtonElement>('[data-tour-goto]'),
  ]
  const playButton = tour.querySelector<HTMLButtonElement>('[data-tour-play]')
  const playLabel = tour.querySelector('[data-tour-play-label]')
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  const captions = [
    ...tour.querySelectorAll<HTMLElement>('.tour-caption [data-step]'),
  ]
  // What a step's click changes: the window, the church's screen, the phones.
  const scenery = [...tour.querySelectorAll<HTMLElement>('[data-step]')].filter(
    (element) => !captions.includes(element),
  )
  const phones = scenery.filter((element) => element.matches('.tour-phone'))
  const pointerElement = tour.querySelector<HTMLElement>('[data-tour-pointer]')
  const screen = tour.querySelector<HTMLElement>('.app-screen')
  const pointer =
    pointerElement && screen ? createPointer(pointerElement, screen) : undefined
  let current = 0
  let state: State = 'idle'
  let onScreen = false
  let tabVisible = !document.hidden
  let acting = 0

  /** Where the step's click lands; none when the phone does it. */
  function targetOf(index: number): Point | undefined {
    const shot = scenery.find(
      (element) =>
        element.matches('.app-state') && Number(element.dataset.step) === index,
    )
    const { pointerX, pointerY } = shot?.dataset ?? {}
    return pointerX && pointerY
      ? { x: Number(pointerX), y: Number(pointerY) }
      : undefined
  }

  /** The step's action, then what it changes; at once unless the tour plays. */
  async function act(index: number, from?: Point) {
    const turn = ++acting
    const target = targetOf(index)
    const moving =
      pointer &&
      state === 'playing' &&
      !reducedMotion &&
      tour.dataset.mode === 'tour'
    if (!moving) {
      if (target) pointer?.place(target)
      mark(scenery, index)
      return
    }
    if (target) {
      if (from) pointer.place(from)
      await pointer.moveTo(target)
      await wait(AIM_MS)
      if (turn !== acting) return
      await pointer.press()
    } else {
      mark(phones, index)
      await wait(TAP_MS)
    }
    if (turn === acting) mark(scenery, index)
  }

  function render() {
    const running = state === 'playing' && onScreen && tabVisible
    tour.dataset.playing = String(running)
    tour.dataset.state = state
    if (!playButton || !playLabel) return
    const label =
      state === 'playing'
        ? playButton.dataset.labelPause
        : state === 'ended'
          ? playButton.dataset.labelReplay
          : state === 'paused'
            ? playButton.dataset.labelResume
            : playButton.dataset.labelPlay
    playLabel.textContent = label ?? ''
    playButton.setAttribute('aria-pressed', String(state === 'playing'))
  }

  function show(index: number, from?: Point) {
    current = Math.min(Math.max(index, 0), total - 1)
    mark(captions, current)
    chapters.forEach((chapter, i) => {
      chapter.toggleAttribute('data-done', i < current)
      chapter.removeAttribute('data-current')
      chapter.removeAttribute('aria-current')
    })
    const chapter = chapters[current]
    if (chapter) {
      // Reflow, so the fill starts again even on the same chapter.
      void chapter.offsetWidth
      chapter.setAttribute('data-current', '')
      chapter.setAttribute('aria-current', 'step')
    }
    if (state === 'ended') state = 'paused'
    render()
    void act(current, from)
  }

  function restart() {
    state = 'playing'
    show(0, POINTER_REST)
  }

  function play() {
    if (state === 'ended') return restart()
    state = 'playing'
    render()
  }

  function pause() {
    if (state !== 'playing') return
    state = 'paused'
    render()
  }

  for (const chapter of chapters) {
    chapter
      .querySelector('.tour-fill')
      ?.addEventListener('animationend', () => {
        if (state !== 'playing') return
        if (current < total - 1) show(current + 1)
        else {
          state = 'ended'
          render()
        }
      })
    chapter.addEventListener('click', () =>
      show(Number(chapter.dataset.tourGoto)),
    )
  }
  playButton?.addEventListener('click', () =>
    state === 'playing' ? pause() : play(),
  )
  tour
    .querySelector('[data-tour-previous]')
    ?.addEventListener('click', () => show(current - 1))
  tour
    .querySelector('[data-tour-next]')
    ?.addEventListener('click', () => show(current + 1))
  tour.querySelector('[data-tour-restart]')?.addEventListener('click', restart)
  // Clicking into the app or the screen hands control to the visitor.
  for (const surface of tour.querySelectorAll(
    '[data-tour-surface], .church-screen',
  )) {
    surface.addEventListener('click', pause)
  }

  document.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (!onScreen || tour.dataset.mode !== 'tour' || isTyping(event.target))
      return
    const target = event.target as Element | null
    const inPlayer = target === document.body || tour.contains(target)
    if (!inPlayer) return
    if (event.key === ' ' && !(target instanceof HTMLButtonElement)) {
      event.preventDefault()
      state === 'playing' ? pause() : play()
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      show(current + 1)
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      show(current - 1)
    }
  })

  // On screen: its captions and controls are, so no step passes unread.
  new IntersectionObserver(
    ([entry]) => {
      onScreen = entry?.isIntersecting ?? false
      const touring = tour.dataset.mode === 'tour'
      if (onScreen && touring && state === 'idle' && !reducedMotion) {
        state = 'playing'
        show(current, POINTER_REST)
      }
      render()
    },
    { threshold: 0.6 },
  ).observe(tour.querySelector('.tour-bar') ?? tour)
  document.addEventListener('visibilitychange', () => {
    tabVisible = !document.hidden
    render()
  })
  show(0)
  return { show, play, pause, restart }
}
