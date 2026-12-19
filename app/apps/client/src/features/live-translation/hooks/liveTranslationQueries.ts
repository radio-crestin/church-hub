import { queryOptions } from '@tanstack/react-query'

import { serverFetch } from '~/utils/serverFetch'
import type {
  AudioDevice,
  LiveTranslationSettings,
  StreamLink,
} from './useLiveTranslation'

/** A live-translation endpoint's answer; a refusal or failure is an error. */
async function readJson<T>(path: string): Promise<T> {
  const res = await serverFetch(path)
  if (!res.ok) throw new Error(`${path} answered ${res.status}`)
  return res.json() as Promise<T>
}

/** The saved settings, as the server keeps them (useLiveTranslation fills the gaps). */
export const liveTranslationSettingsQuery = () =>
  queryOptions({
    queryKey: ['live-translation', 'settings'],
    queryFn: () =>
      readJson<Partial<LiveTranslationSettings>>(
        '/api/live-translation/settings',
      ),
  })

/** The church computer's sound cards (none without its audio library). */
export const audioDevicesQuery = () =>
  queryOptions({
    queryKey: ['live-translation', 'devices'],
    queryFn: async (): Promise<AudioDevice[]> => {
      const data = await readJson<{ devices?: unknown }>(
        '/api/live-translation/devices',
      )
      return Array.isArray(data.devices) ? data.devices : []
    },
    retry: false,
  })

/** The listeners' room and the link that opens it. */
export const streamLinkQuery = () =>
  queryOptions({
    queryKey: ['live-translation', 'stream-link'],
    queryFn: () => readJson<StreamLink>('/api/live-translation/stream-secret'),
  })
