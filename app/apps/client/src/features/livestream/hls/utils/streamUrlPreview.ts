import type { S3StorageInput } from '~/features/s3-storage'

const trimSlashes = (value: string) => value.trim().replace(/^\/+|\/+$/g, '')

/**
 * Where a stream's master playlist will be, as the form now reads:
 * `<public URL>/<prefix>/<date_time_id>/index.m3u8`; null without a URL.
 */
export function streamUrlPreview(
  form: Pick<S3StorageInput, 'publicBaseUrl' | 'pathPrefix'>,
  folder: string,
): string | null {
  const base = form.publicBaseUrl.trim().replace(/\/+$/, '')
  if (!base) return null
  return [base, trimSlashes(form.pathPrefix), folder, 'index.m3u8']
    .filter(Boolean)
    .join('/')
}
