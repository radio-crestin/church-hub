import { fetcher } from '~/utils/fetcher'
import type { InterruptedSlide } from '../types'

const INTERRUPTED_URL = '/api/presentation/interrupted'

export async function getInterruptedSlide(): Promise<InterruptedSlide | null> {
  const body = await fetcher<{
    data?: InterruptedSlide | null
    error?: string
  }>(INTERRUPTED_URL)
  if (body.error) throw new Error(body.error)
  return body.data ?? null
}

export async function dismissInterruptedSlide(): Promise<void> {
  const body = await fetcher<{ error?: string }>(INTERRUPTED_URL, {
    method: 'DELETE',
  })
  if (body.error) throw new Error(body.error)
}
