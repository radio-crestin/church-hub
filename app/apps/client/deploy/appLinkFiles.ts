import { NOT_APP_PATHS } from '../src/features/app-banner/appLinkPaths'
import {
  ANDROID_CERT_FINGERPRINTS,
  ANDROID_PACKAGE,
  IOS_APP_ID,
} from '../src/features/app-banner/storeIds'

/**
 * Apple's apple-app-site-association: iOS opens the hub's links in the
 * store app, every path but the landing's, the backend's and the others
 * in NOT_APP_PATHS (components are read in order, the first match wins).
 */
function appleAppSiteAssociation() {
  return {
    applinks: {
      details: [
        {
          appIDs: [IOS_APP_ID],
          components: [
            ...NOT_APP_PATHS.map((path) => ({ '/': path, exclude: true })),
            { '/': '*' },
          ],
        },
      ],
    },
  }
}

/** Google's Digital Asset Links: Android opens the hub's links in the app. */
function assetLinks() {
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: ANDROID_PACKAGE,
        sha256_cert_fingerprints: ANDROID_CERT_FINGERPRINTS,
      },
    },
  ]
}

/**
 * The files iOS and Android fetch from the hub to verify that its links may
 * open the store app, by the path the web app's build writes them to
 * (docs/app-links.md).
 */
export function appLinkFiles(): Record<string, string> {
  const json = (content: unknown) => `${JSON.stringify(content, null, 2)}\n`
  return {
    '.well-known/apple-app-site-association': json(appleAppSiteAssociation()),
    '.well-known/assetlinks.json': json(assetLinks()),
  }
}
