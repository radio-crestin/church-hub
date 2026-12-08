import { useState } from 'react'

import { useMediaQuery } from '~/hooks/useMediaQuery'
import { createLogger } from '~/utils/logger'

const logger = createLogger('shared-screens:layout')

/** This device's choice, kept across visits. */
const STORAGE_KEY = 'church-hub:watch-layout'
/** A phone, upright or turned: its short side under 600 CSS px. */
const PHONE_QUERY = '(max-width: 599px), (max-height: 599px)'

/**
 * fit: the slide laid out for the phone's own shape, its text as large as
 * its box allows; shared: exactly the shared screen, scaled to fit.
 */
export type ViewerLayout = 'fit' | 'shared'

function readChoice(): ViewerLayout {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'shared' ? 'shared' : 'fit'
  } catch (error) {
    // Storage off (a private window): the default, this visit only.
    logger.debug('Layout choice not read', error)
    return 'fit'
  }
}

/**
 * How the viewer lays the screen out: fitted to a phone unless its viewer
 * chose "As shared" there (remembered on the device); a tablet or a
 * computer shows the screen exactly as shared, which its window holds well.
 */
export function useViewerLayout() {
  const isPhone = useMediaQuery(PHONE_QUERY)
  const [choice, setChoice] = useState(readChoice)
  const choose = (layout: ViewerLayout) => {
    setChoice(layout)
    try {
      localStorage.setItem(STORAGE_KEY, layout)
    } catch (error) {
      logger.debug('Layout choice not kept', error)
    }
  }
  return {
    /** The choice is offered: a phone. */
    canFit: isPhone,
    layout: isPhone ? choice : ('shared' as ViewerLayout),
    choose,
  }
}
