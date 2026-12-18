import type { TFunction } from 'i18next'

/** How long the disk lasts at `tracks` tracks: "about 41 h at 32 tracks", in minutes under an hour. */
export function lastsText(
  t: TFunction<'mixing'>,
  seconds: number,
  tracks: number,
): string {
  return seconds >= 3600
    ? t('recordings.disk.lasts', {
        hours: Math.floor(seconds / 3600),
        count: tracks,
      })
    : t('recordings.disk.lastsMinutes', {
        minutes: Math.floor(seconds / 60),
        count: tracks,
      })
}
