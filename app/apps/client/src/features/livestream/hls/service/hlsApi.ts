import type { S3StorageInput } from '~/features/s3-storage'
import { fetcher } from '~/utils/fetcher'
import type {
  HlsConfig,
  HlsConfigInput,
  HlsTestResult,
  HlsUploadStatus,
} from '../types'

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetcher<{ data?: T; error?: string }>(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  })
  if (response.error) throw new Error(response.error)
  return response.data as T
}

export const getHlsConfig = () =>
  call<HlsConfig | null>('/api/livestream/hls/config')

export const saveHlsConfig = (input: HlsConfigInput) =>
  call<HlsConfig>('/api/livestream/hls/config', {
    method: 'PUT',
    body: JSON.stringify(input),
  })

export const testHlsStorage = (input: S3StorageInput) =>
  call<HlsTestResult>('/api/livestream/hls/test', {
    method: 'POST',
    body: JSON.stringify(input),
  })

export const getHlsStatus = () =>
  call<HlsUploadStatus>('/api/livestream/hls/status')
