import { useEffect } from 'react'

import { markAfterPaint } from '../utils/markAfterPaint'

/**
 * Marks a page of the web app's own on screen (markStep): its first paint
 * is its shell and its content at once, drawn from what was fetched
 * before it rendered (a shared song, a church's page).
 */
export function FirstPaintMarks() {
  useEffect(() => {
    markAfterPaint('shell-painted')
    markAfterPaint('content')
  }, [])
  return null
}
