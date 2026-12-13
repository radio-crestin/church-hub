/**
 * The store app's identities, in one place (docs/app-links.md): the web
 * app's "Open in the app" banner and the files that let iOS and Android
 * open the hub's links in the app (deploy/appLinkFiles.ts) read them.
 */

/** The host whose links the store app opens. */
export const APP_LINK_HOST = 'hub.radiocrestin.ro'

/** The iOS app: its Apple team id and bundle id. */
export const IOS_APP_ID = 'CKFK7S3569.ro.radiocrestin.churchhub'

/**
 * The App Store's numeric id of the app (its Apple ID in App Store Connect,
 * apps.apple.com/app/id<this>): Safari's Smart App Banner names it. Empty,
 * there would be no banner.
 */
export const APP_STORE_ID = '6846588018'

export const ANDROID_PACKAGE = 'ro.radiocrestin.churchhub'

export const PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`

/**
 * The SHA-256 fingerprints of the keys the Android app is signed with
 * (Play Console › App integrity › App signing): a phone verifies the
 * hub's links only for an app signed with one of them.
 */
export const ANDROID_CERT_FINGERPRINTS = [
  // Google Play's app-signing key: every install from the Play Store.
  '1E:84:82:FE:23:50:D9:4D:94:10:4F:01:72:1A:95:A7:5F:65:3D:90:59:99:E7:50:ED:EE:1F:0B:EF:C8:2E:71',
  // Upload key: the builds we sign ourselves (bun run mobile:android:release).
  'AB:57:5B:CD:94:42:A9:1C:D0:4C:60:0C:F2:A8:87:E4:6B:25:76:51:2C:5A:16:04:52:AE:10:35:73:5C:0A:58',
]
