import { useRef } from 'react'

/** How long a pause ends a typed word, as in a native list. */
const RESET_MS = 500

/** Collects letters typed in quick succession into one word to jump to. */
export function useTypeahead() {
  const typed = useRef('')
  const timer = useRef<number | undefined>(undefined)
  return (letter: string) => {
    window.clearTimeout(timer.current)
    typed.current += letter
    timer.current = window.setTimeout(() => {
      typed.current = ''
    }, RESET_MS)
    return typed.current
  }
}
