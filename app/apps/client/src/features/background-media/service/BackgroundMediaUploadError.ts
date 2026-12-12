import type { BackgroundMediaErrorCode } from './types'

/** Sizes a refusal names: the file limit, or the church's storage used and total. */
export interface UploadRefusalSizes {
  maxBytes?: number
  usedBytes?: number
  quotaBytes?: number
}

/** A refused or failed upload; `code` picks the message shown to the operator. */
export class BackgroundMediaUploadError extends Error {
  readonly code: BackgroundMediaErrorCode
  readonly sizes: UploadRefusalSizes

  constructor(
    code: BackgroundMediaErrorCode,
    message: string,
    sizes: UploadRefusalSizes = {},
  ) {
    super(message)
    this.name = 'BackgroundMediaUploadError'
    this.code = code
    this.sizes = sizes
  }
}
