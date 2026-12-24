/**
 * An S3-compatible bucket the user connects (song sources publish to one,
 * livestreams upload their HLS to another): checking a form, writing and
 * deleting objects, and the view the client gets without the secret.
 */
export { allowReadsFrom } from './allowReadsFrom'
export type { PublicReads } from './checkPublicReads'
export { joinKey } from './joinKey'
export { listsFilesAbove } from './listsFilesAbove'
export { type Bucket, openBucket } from './openBucket'
export { resolveS3Storage } from './resolveS3Storage'
export { testS3Storage } from './testS3Storage'
export { toS3StorageView } from './toS3StorageView'
export type {
  S3ObjectHeaders,
  S3Storage,
  S3StorageInput,
  S3StorageView,
} from './types'
