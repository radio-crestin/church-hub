import { fill } from '../i18n/fill'

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  )
}

/** Whether the element is on screen now, kept up to date. */
function watchVisibility(element: Element) {
  const state = { visible: true }
  new IntersectionObserver(([entry]) => {
    state.visible = entry?.isIntersecting ?? true
  }).observe(element)
  return state
}

/**
 * Previous / Next and the arrow keys move the hero's slide, as in the app;
 * the caption and position follow. The keys work while the slide is on
 * screen. No autoplay: the visitor drives.
 */
export function setUpStage() {
  const stage = document.querySelector<HTMLElement>('[data-stage]')
  if (!stage) return
  const slides = [...stage.querySelectorAll<HTMLElement>('[data-slide]')]
  const captions = [...stage.querySelectorAll<HTMLElement>('[data-caption]')]
  const position = stage.querySelector<HTMLElement>('[data-position]')
  const onScreen = watchVisibility(stage)
  let current = 0

  function show(index: number) {
    current = (index + slides.length) % slides.length
    slides.forEach((slide, i) => {
      slide.toggleAttribute('data-active', i === current)
      slide.setAttribute('aria-hidden', String(i !== current))
    })
    captions.forEach((caption, i) => {
      caption.toggleAttribute('data-active', i === current)
    })
    if (position?.dataset.template) {
      position.textContent = fill(position.dataset.template, {
        current: current + 1,
        total: slides.length,
      })
    }
  }

  stage
    .querySelector('[data-previous]')
    ?.addEventListener('click', () => show(current - 1))
  stage
    .querySelector('[data-next]')
    ?.addEventListener('click', () => show(current + 1))
  document.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (isTyping(event.target) || !onScreen.visible) return
    if (event.key === 'ArrowRight') show(current + 1)
    else if (event.key === 'ArrowLeft') show(current - 1)
  })
}
