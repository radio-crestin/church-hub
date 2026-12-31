import type { ReactNode } from 'react'

import type { PictureBox } from '../../hooks/usePictureBox'
import type { WebPageSection } from '../../types'

const percent = (part: number) => `${part * 100}%`

interface SectionShadeProps {
  /** Where the page's picture lies. */
  box: PictureBox
  /** Null: all of the page is dimmed. */
  section: WebPageSection | null
  isSelecting?: boolean
  children?: ReactNode
}

/** The page's preview dimmed but for the section the screens show. */
export function SectionShade({
  box,
  section,
  isSelecting = false,
  children,
}: SectionShadeProps) {
  return (
    <div
      data-testid="web-page-section-shade"
      className={`pointer-events-none absolute overflow-hidden ${section ? '' : 'bg-black/60'}`}
      style={box}
    >
      {section && (
        <div
          data-testid="web-page-section"
          className={`absolute shadow-[0_0_0_200vmax_rgb(0_0_0/0.6)] ${isSelecting ? 'outline-2 outline-focus' : 'outline-1 outline-white/75'}`}
          style={{
            left: percent(section.x),
            top: percent(section.y),
            width: percent(section.width),
            height: percent(section.height),
          }}
        >
          {children}
        </div>
      )}
    </div>
  )
}
