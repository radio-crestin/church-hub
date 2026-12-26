import { createContext } from 'react'

/**
 * The box that scrolls what is inside it, where a component made its own
 * scroller (an overlay scrollbar's viewport); null where none did.
 */
export const ScrollViewportContext = createContext<HTMLElement | null>(null)
