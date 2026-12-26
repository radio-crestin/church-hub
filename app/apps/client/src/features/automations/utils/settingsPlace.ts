import type { LinkProps } from '@tanstack/react-router'

import type { AutomationItem } from '../types'

type Place = Pick<LinkProps, 'to' | 'params' | 'search'>

/** Where an automation's own settings are; a mixer's: its editor here. */
export function settingsPlace({ key, what }: AutomationItem): Place {
  switch (what.kind) {
    case 'mixer':
      return { to: '/automations', search: { edit: what.automation.id } }
    case 'contentScene':
      return { to: '/settings/livestream/scenes' }
    case 'streamStartScene':
    case 'streamStopScene':
    case 'youtubeStart':
    case 'youtubeStop':
    case 'youtubeChapters':
      return { to: '/settings/livestream/youtube' }
    case 'streamUpload':
      return { to: '/settings/livestream/hls' }
    case 'presentationStart':
    case 'presentationStop':
    case 'presentationAppStart':
    case 'presentationDays':
    case 'presentationAutoplay':
      return {
        to: '/schedules/$scheduleId',
        params: { scheduleId: String(what.scheduleId) },
      }
    case 'countdown':
      return { to: '/settings/presentations' }
    case 'screenOpen':
      return { to: '/settings/screens' }
    case 'biblePresent':
      return { to: '/settings/bible/presenting' }
    case 'musicFade':
    case 'musicZeroAfterStop':
    case 'musicStartAtZero':
      return { to: '/settings/music' }
    case 'songUpdates':
      return { to: '/settings/songs/get-songs' }
    case 'driveBackup':
    case 'cloudBackup':
    case 'sync':
      return { to: '/settings/backup' }
    case 'webhook':
      return {
        to: '/settings/webhooks/$webhookId',
        params: { webhookId: key.slice(key.indexOf(':') + 1) },
      }
    case 'appAutostart':
      return { to: '/settings/updates' }
  }
}
