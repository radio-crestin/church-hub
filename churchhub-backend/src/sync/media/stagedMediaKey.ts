/**
 * Where a device's upload lands until it is checked, `uploads/<churchId>/media/<hash>`:
 * outside the church's secret path, which a presigned URL would tell its
 * holder, and under no public prefix (isPublicKey).
 */
export const stagedMediaKey = (churchId: string, hash: string) =>
  `uploads/${churchId}/media/${hash}`
