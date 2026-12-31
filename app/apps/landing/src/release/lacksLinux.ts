import type { Downloads } from './pickDownloads'

/** Whether the hub's versions are known and none for Linux can be offered: the page says so. */
export function lacksLinux(downloads: Downloads): boolean {
  return Boolean(downloads.latest) && !downloads.byPlatform['linux-x64']
}
