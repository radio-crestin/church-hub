import type { KeptBody } from './types'
import { InvalidRequestError } from '../InvalidRequestError'

/** The JSON a request sent, in the heavy job that reads it. */
export async function readKeptJson<T>({ path, text }: KeptBody): Promise<T> {
  const json = path ? await Bun.file(path).text() : (text ?? '')
  try {
    return JSON.parse(json) as T
  } catch {
    throw new InvalidRequestError('Invalid JSON body')
  }
}
