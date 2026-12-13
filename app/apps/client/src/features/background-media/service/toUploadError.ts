import {
  BackgroundMediaUploadError,
  type UploadRefusalSizes,
} from './BackgroundMediaUploadError'

/**
 * What a refused upload tells the operator, from the server's answer: a
 * full church storage (with its numbers), a file over the storage's or the
 * PC's limit, another type, or a plain failure.
 */
export function toUploadError(
  status: number,
  body: { code?: string } & UploadRefusalSizes,
): BackgroundMediaUploadError {
  const message = `Upload failed with status ${status}${body.code ? ` (${body.code})` : ''}`
  const sizes = {
    maxBytes: body.maxBytes,
    usedBytes: body.usedBytes,
    quotaBytes: body.quotaBytes,
  }
  if (body.code === 'quota_exceeded') {
    return new BackgroundMediaUploadError('storageFull', message, sizes)
  }
  if (body.code === 'needs_church_pc') {
    return new BackgroundMediaUploadError('needsChurchPc', message)
  }
  if (body.code === 'file_too_large') {
    return new BackgroundMediaUploadError(
      'fileTooLargeForStorage',
      message,
      sizes,
    )
  }
  if (status === 413)
    return new BackgroundMediaUploadError('fileTooLarge', message)
  if (status === 415)
    return new BackgroundMediaUploadError('unsupportedType', message)
  return new BackgroundMediaUploadError('uploadFailed', message)
}
