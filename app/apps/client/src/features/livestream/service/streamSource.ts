import i18n from 'i18next'

import { fetcher } from '../../../utils/fetcher'
import type {
  CaptureDevices,
  ObsRelaySetup,
  StreamEngineStatus,
  StreamSourceConfig,
  StreamSourceConfigUpdate,
  VideoEncoderName,
} from '../types'

const BASE = '/api/livestream/source'

/** The answer's data, or its error as a thrown Error. */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetcher<{ data?: T; error?: string }>(
    `${BASE}${path}`,
    init,
  )
  if (response.data === undefined) {
    throw new Error(sourceErrorText(response.error ?? 'request_failed'))
  }
  return response.data
}

const post = { method: 'POST' }

export const getStreamSourceConfig = () =>
  request<StreamSourceConfig>('/config')

export const updateStreamSourceConfig = (update: StreamSourceConfigUpdate) =>
  request<StreamSourceConfig>('/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(update),
  })

export const renewIngestKey = () =>
  request<StreamSourceConfig>('/ingest-key', post)

export const getCaptureDevices = () => request<CaptureDevices>('/devices')

export const getVideoEncoder = () =>
  request<{ encoder: VideoEncoderName; hardware: boolean }>('/encoder')

export const getStreamEngineStatus = () =>
  request<StreamEngineStatus>('/status')

export const getObsRelaySetup = () => request<ObsRelaySetup>('/obs')

export const pointObsToChurchHub = () =>
  request<ObsRelaySetup>('/obs/use-church-hub', post)

export const restoreObsStreamService = () =>
  request<ObsRelaySetup>('/obs/restore', post)

/** Translate known server responses without changing the API or third-party errors. */
function sourceErrorText(message: string): string {
  if (message.startsWith('Invalid stream source settings:'))
    return i18n.t('livestream:serverErrors.invalid')
  switch (message) {
    case 'Stop the stream before changing where it comes from':
      return i18n.t('livestream:serverErrors.stop')
    case 'request_failed':
    case 'Saving failed':
      return i18n.t('livestream:serverErrors.failed')
    default:
      return message
  }
}
