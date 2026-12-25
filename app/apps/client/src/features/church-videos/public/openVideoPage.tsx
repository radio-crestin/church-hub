import i18n from 'i18next'
import type { ReactNode } from 'react'

import videosEN from '~/i18n/locales/en/videos.json'
import videosRO from '~/i18n/locales/ro/videos.json'
import { EmbedPage } from './EmbedPage'
import { SecretPage } from './SecretPage'
import { WatchPage } from './WatchPage'
import type { VideoPageAddress } from '../service/videoPageAddress'

/** The texts of these pages, beside the web app's own (initPublicI18n), which never downloads them. */
export function addVideoTexts(): void {
  i18n.addResourceBundle('en', 'videos', videosEN)
  i18n.addResourceBundle('ro', 'videos', videosRO)
}

/** The page of a video address (videoPageAddress). */
export function videoPage(address: VideoPageAddress): ReactNode {
  const { service } = address
  if (address.kind === 'secret')
    return <SecretPage service={service} token={address.token} />
  if (address.kind === 'embed')
    return <EmbedPage service={service} id={address.id} />
  return <WatchPage service={service} id={address.id} />
}
