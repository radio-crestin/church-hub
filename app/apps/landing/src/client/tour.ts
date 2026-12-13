/**
 * The hero's guided player (src/components/hero-scene/). In the tour's mode
 * (`data-mode="tour"`) it plays on its own once it is on screen: each step's
 * fill runs for --step-ms and its end moves to the next step. The visitor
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
  let current = 0
  let state: State = 'idle'
  let onScreen = false
  let tabVisible = !document.hidden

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

  function show(index: number) {
    current = Math.min(Math.max(index, 0), total - 1)
    for (const element of tour.querySelectorAll<HTMLElement>('[data-step]')) {
      const active = Number(element.dataset.step) === current
      element.toggleAttribute('data-active', active)
      element.setAttribute('aria-hidden', String(!active))
    }
    for (const cursor of tour.querySelectorAll<HTMLElement>(
      '[data-cursor-step]',
    )) {
      cursor.toggleAttribute(
        'data-active',
        Number(cursor.dataset.cursorStep) === current,
      )
    }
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
  }

  function play() {
    if (state === 'ended') show(0)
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
  tour.querySelector('[data-tour-restart]')?.addEventListener('click', () => {
    show(0)
    play()
  })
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
  return { show, play, pause }
}
