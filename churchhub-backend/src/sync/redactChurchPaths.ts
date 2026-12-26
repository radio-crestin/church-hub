/**
 * `text` with every church prefix (`churches/<churchId>-<pathSecret>`, also
 * percent-encoded as `churches%2F…`, in any case) replaced by
 * `churches/<redacted>`, and every device's read address (`sync/read/…`):
 * they are the read permission, so logs never carry them. A second net:
 * storage errors already leave keys out.
 */
export function redactChurchPaths(text: string): string {
  return text
    .replace(/churches(?:\/|%2F)[A-Za-z0-9_%-]+/gi, 'churches/<redacted>')
    .replace(/sync(?:\/|%2F)read(?:\/|%2F)[A-Za-z0-9_%/-]+/gi, 'sync/read/<redacted>')
}
