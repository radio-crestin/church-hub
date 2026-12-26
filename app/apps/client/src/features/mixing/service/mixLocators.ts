import { mixingRequest } from './mixingRequest'
import type { MixLocator } from '../types'

export function fetchMixLocators(): Promise<MixLocator[]> {
  return mixingRequest<MixLocator[]>('locators')
}

/** Marks a moment (now when `at` is omitted), or changes what is given of locator `id`. */
export function saveMixLocator(input: {
  id?: number
  name?: string
  at?: number
  note?: string
}): Promise<MixLocator> {
  const { id, ...body } = input
  return id === undefined
    ? mixingRequest<MixLocator>('locators', body)
    : mixingRequest<MixLocator>(`locators/${id}`, body, 'PUT')
}

/** A removal's Undo: the same locator back. */
export function undeleteMixLocator(id: number): Promise<MixLocator> {
  return mixingRequest<MixLocator>(`locators/${id}/undelete`, {})
}

export function deleteMixLocator(id: number): Promise<{ deleted: number }> {
  return mixingRequest(`locators/${id}`, undefined, 'DELETE')
}
