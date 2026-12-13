import type { ProjectedSlide } from '../../tour'
import { usePage } from '../PageContext'

/** One slide as the app's projection renders it: black, white Fira Sans. */
export function ProjectedContent({ slide }: { slide: ProjectedSlide }) {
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
