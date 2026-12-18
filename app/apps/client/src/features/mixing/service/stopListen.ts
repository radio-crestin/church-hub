import { mixingRequest } from './mixingRequest'

/** Ends the listen: every solo back as the console had it. */
export function stopListen(): Promise<{ restoreFailed: string[] }> {
  return mixingRequest('listen', undefined, 'DELETE')
}
