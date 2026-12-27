import type { StreamSource } from '../../stream-session'
import type { StreamSourceConfig } from '../types'

export const DEFAULT_STREAM_SOURCE_CONFIG: StreamSourceConfig = {
  source: 'obs-direct',
  ingestPort: 1935,
  camera: {
    videoDevice: null,
    videoDeviceName: null,
    audioDevice: null,
    audioDeviceName: null,
    resolution: '1080p',
    fps: 30,
    videoBitrateKbps: 4500,
    audioBitrateKbps: 128,
  },
}

const SOURCES: StreamSource[] = ['obs-direct', 'obs-relay', 'camera']

function fail(message: string): never {
  throw new Error(`Invalid stream source settings: ${message}`)
}

function integerIn(value: unknown, min: number, max: number, name: string) {
  if (
    !Number.isInteger(value) ||
    (value as number) < min ||
    (value as number) > max
  ) {
    fail(`${name} must be a whole number from ${min} to ${max}`)
  }
  return value as number
}

const textOrNull = (value: unknown, name: string) => {
  if (value === null || typeof value === 'string') return value
  return fail(`${name} must be a text or null`)
}

/**
 * Checks settings (stored, or sent by a client) and fills in what they lack
 * from the defaults; throws, naming the field, on a wrong value.
 */
export function parseStreamSourceConfig(input: unknown): StreamSourceConfig {
  const value = (input ?? {}) as Partial<StreamSourceConfig>
  const defaults = DEFAULT_STREAM_SOURCE_CONFIG
  const camera = { ...defaults.camera, ...value.camera }
  const source = value.source ?? defaults.source
  if (!SOURCES.includes(source))
    fail(`source must be one of ${SOURCES.join(', ')}`)
  if (!['720p', '1080p'].includes(camera.resolution))
    fail('resolution must be 720p or 1080p')
  if (![25, 30].includes(camera.fps)) fail('fps must be 25 or 30')
  return {
    source,
    ingestPort: integerIn(
      value.ingestPort ?? defaults.ingestPort,
      1024,
      65535,
      'ingestPort',
    ),
    camera: {
      videoDevice: textOrNull(camera.videoDevice, 'videoDevice'),
      videoDeviceName: textOrNull(camera.videoDeviceName, 'videoDeviceName'),
      audioDevice: textOrNull(camera.audioDevice, 'audioDevice'),
      audioDeviceName: textOrNull(camera.audioDeviceName, 'audioDeviceName'),
      resolution: camera.resolution,
      fps: camera.fps,
      videoBitrateKbps: integerIn(
        camera.videoBitrateKbps,
        500,
        20000,
        'videoBitrateKbps',
      ),
      audioBitrateKbps: integerIn(
        camera.audioBitrateKbps,
        64,
        320,
        'audioBitrateKbps',
      ),
    },
  }
}
