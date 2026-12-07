import { fill } from '../i18n/fill'

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  )
}

/**
 * Previous / Next and the arrow keys move the stage's slide, as in the app;
 * the strip's caption and position follow. No autoplay: the visitor drives.
 */
export function setUpStage() {
  const stage = document.querySelector<HTMLElement>('[data-stage]')
  if (!stage) return
  const slides = [...stage.querySelectorAll<HTMLElement>('[data-slide]')]
  const captions = [...stage.querySelectorAll<HTMLElement>('[data-caption]')]
  const position = stage.querySelector<HTMLElement>('[data-position]')
  let current = 0

  function show(index: number) {
    current = (index + slides.length) % slides.length
    slides.forEach((slide, i) => {
      slide.toggleAttribute('data-active', i === current)
      if (i > 0) slide.setAttribute('aria-hidden', String(i !== current))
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
    if (isTyping(event.target)) return
    if (event.key === 'ArrowRight') show(current + 1)
    else if (event.key === 'ArrowLeft') show(current - 1)
  })
}
