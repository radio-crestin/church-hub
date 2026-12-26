const TYPES: Record<string, string> = {
  gz: 'application/gzip',
  jpg: 'image/jpeg',
  json: 'application/json',
  mp4: 'video/mp4',
}

/** A release file's type by its name; anything not listed is bytes to download. */
export function releaseContentType(name: string): string {
  return TYPES[name.split('.').pop() ?? ''] ?? 'application/octet-stream'
}
