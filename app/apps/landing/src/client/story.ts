/**
 * The run-of-show: as a chapter reaches the middle of the screen, it lights
 * up and the sticky room beside it (wide screens) shows its devices.
 */
export function setUpStory() {
  const chapters = [...document.querySelectorAll<HTMLElement>('[data-chapter]')]
  const figures = [
    ...document.querySelectorAll<HTMLElement>('[data-chapter-figure]'),
  ]
  const day = document.querySelector<HTMLElement>('[data-story]')
  if (!day || chapters.length === 0) return
  // From here the wide layout's sticky room can follow the chapters.
  day.dataset.enhanced = ''

  function activate(index: string) {
    for (const element of [...chapters, ...figures]) {
      const own = element.dataset.chapter ?? element.dataset.chapterFigure
      element.toggleAttribute('data-active', own === index)
    }
  }

  // The chapter across the middle line: two can touch the band at once.
  function chapterAtMiddle() {
    const middle = window.innerHeight / 2
    return chapters.find((chapter) => {
      const box = chapter.getBoundingClientRect()
      return box.top <= middle && box.bottom > middle
    })
  }

  const observer = new IntersectionObserver(
    () => {
      const index = chapterAtMiddle()?.dataset.chapter
      if (index !== undefined) activate(index)
    },
    { rootMargin: '-45% 0px -45% 0px' },
  )
  for (const chapter of chapters) observer.observe(chapter)
}
