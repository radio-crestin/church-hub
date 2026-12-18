import { mixingRequest } from './mixingRequest'

/** The console's Clear solo: a listen ends, every solo switch goes off. */
export function clearSolo(): Promise<{ cleared: number }> {
  return mixingRequest('console/clear-solo', {})
}
