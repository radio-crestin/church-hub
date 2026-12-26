import { createContext, useContext } from 'react'

/**
 * Whether the texts drawn here type themselves in, or come in piece by piece
 * with a text effect, when their template asks for it. Off by default, so
 * thumbnails and editors show the finished text; the projected screen and the
 * operator's live preview turn it on.
 */
export const TextMotionContext = createContext(false)

export function useTextMotion(): boolean {
  return useContext(TextMotionContext)
}
