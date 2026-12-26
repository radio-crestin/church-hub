/**
 * The process that copies the releases and builds the songs (startReleasesWorker):
 * hashing, packing and parsing them never holds up a request.
 */
import type { Bindings } from '../../types'
import { readReleaseSettings } from './releaseSettings'
import { runReleasesJob } from './runReleasesJob'

// It ends with the hub, however that ends.
process.on('disconnect', () => process.exit())

const settings = readReleaseSettings(process.env)
if (!settings) throw new Error('this backend copies no releases')
await runReleasesJob(settings, process.env as unknown as Bindings)
