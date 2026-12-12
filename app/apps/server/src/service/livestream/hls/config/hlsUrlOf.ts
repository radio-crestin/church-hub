import { openBucket, type S3Storage } from '../../../s3-storage'

/** A stream's master playlist: `<public URL>/<prefix>/<folder>/index.m3u8`. */
export function hlsUrlOf(storage: S3Storage, folder: string): string {
  return openBucket(storage, folder).publicUrl('index.m3u8')
}
