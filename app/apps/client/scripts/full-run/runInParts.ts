import { mergeParts } from './mergeParts'
import { type LanesRun, runLanes } from './runLanes'

export interface PartsRun extends Omit<LanesRun, 'stop'> {
  /** Every spec file the run was to run, with its number of tests. */
  listed: ReadonlyMap<string, number>
}

/**
 * Runs the specs on lanes and joins their results into one run's (prepareRun
 * comes first). Resolves to whether every test passed and none is missing.
 * Asked to stop, it lets the parts close their servers and browsers and still
 * reports what ran; asked twice, it dies at once.
 */
export async function runInParts({
  listed,
  ...lanes
}: PartsRun): Promise<boolean> {
  const stop = new AbortController()
  for (const signal of ['SIGINT', 'SIGTERM'] as const)
    process.once(signal, () => stop.abort())
  const passed = await runLanes({ ...lanes, stop: stop.signal })
  const complete = mergeParts(listed)
  return passed && complete
}
