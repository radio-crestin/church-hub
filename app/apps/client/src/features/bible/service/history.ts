import { fetcher } from '../../../utils/fetcher'
import type { AddToHistoryInput, BibleHistoryItem } from '../types'

/** A verse put in the history, and how many the history has with it. */
export interface ShownVerse {
  item: BibleHistoryItem
  total: number
}

export async function getHistory(): Promise<BibleHistoryItem[]> {
  const response = await fetcher<{ data: BibleHistoryItem[] }>(
    '/api/bible-history',
  )
  return response.data ?? []
}

export async function addToHistory(
  input: AddToHistoryInput,
): Promise<ShownVerse | null> {
  const response = await fetcher<{ data: BibleHistoryItem; total: number }>(
    '/api/bible-history',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    },
  )
  return response.data ? { item: response.data, total: response.total } : null
}

export async function clearHistory(): Promise<boolean> {
  const response = await fetcher<{ success: boolean }>('/api/bible-history', {
    method: 'DELETE',
  })
  return response.success ?? false
}
