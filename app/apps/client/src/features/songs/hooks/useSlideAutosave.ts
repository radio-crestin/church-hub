import { useCallback, useEffect, useRef, useState } from 'react'

import { createLogger } from '~/utils/logger'
import { useUpsertSlide } from './useUpsertSlide'
import type { UpsertSlideInput } from '../types'

const logger = createLogger('app:songs')

interface Version {
  input: UpsertSlideInput
  number: number
}

/**
 * Saves one slide shortly after its last change. Saves run one after another,
 * so an older one can never land after a newer one. A save that fails leaves
 * the slide unsaved: `failed` turns true, and the next `flush` tries again.
 */
export function useSlideAutosave(delayMs: number) {
  const { mutateAsync: upsertSlide } = useUpsertSlide()
  const latest = useRef<Version | null>(null)
  const savedNumber = useRef(0)
  const queue = useRef<Promise<boolean>>(Promise.resolve(true))
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [failed, setFailed] = useState(false)

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }

  const saveVersion = useCallback(
    async ({ input, number }: Version): Promise<boolean> => {
      if (number <= savedNumber.current) return true
      try {
        const result = await upsertSlide(input)
        if (!result.success) throw new Error(result.error ?? 'save failed')
        savedNumber.current = Math.max(savedNumber.current, number)
        setFailed(false)
        return true
      } catch (error) {
        logger.error('Could not save the slide', { error })
        setFailed(true)
        return false
      }
    },
    [upsertSlide],
  )

  /** Saves what is not saved yet, now; resolves to whether it all is. */
  const flush = useCallback((): Promise<boolean> => {
    clearTimer()
    const version = latest.current
    const next = queue.current.then(() =>
      version ? saveVersion(version) : true,
    )
    queue.current = next
    return next
  }, [saveVersion])

  const delayRef = useRef(delayMs)
  delayRef.current = delayMs

  const schedule = useCallback(
    (input: UpsertSlideInput) => {
      latest.current = { input, number: (latest.current?.number ?? 0) + 1 }
      clearTimer()
      timer.current = setTimeout(() => void flush(), delayRef.current)
    },
    [flush],
  )

  // Closed or left before its save, what was typed is saved now.
  useEffect(
    () => () => {
      if (timer.current) void flush()
    },
    [flush],
  )

  return { schedule, flush, failed }
}
