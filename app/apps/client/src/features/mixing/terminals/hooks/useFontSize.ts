import { useCallback, useState } from 'react'

import {
  DEFAULT_FONT_SIZE,
  FONT_SIZE_KEY,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
} from '../constants'

const clamp = (size: number) =>
  Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(size)))

function saved(): number {
  const value = Number(localStorage.getItem(FONT_SIZE_KEY))
  return value ? clamp(value) : DEFAULT_FONT_SIZE
}

/** This device's terminal text size: larger, smaller, or back to the default. */
export function useFontSize() {
  const [size, setSize] = useState(saved)
  const change = useCallback((next: number) => {
    const value = clamp(next)
    localStorage.setItem(FONT_SIZE_KEY, String(value))
    setSize(value)
  }, [])
  return {
    size,
    zoom: useCallback(
      (delta: number) =>
        change(delta === 0 ? DEFAULT_FONT_SIZE : saved() + delta),
      [change],
    ),
  }
}
