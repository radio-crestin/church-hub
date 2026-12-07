import { isWebApp } from '~/config'
import { ChurchHubCloudPage } from './ChurchHubCloudPage'
import { WebCloudPage } from '../details/components/WebCloudPage'

/** Settings › Church Hub Cloud: set up and detailed on the church computer, detailed on the web app. */
export function CloudSettingsPage() {
  return isWebApp ? <WebCloudPage /> : <ChurchHubCloudPage />
}
