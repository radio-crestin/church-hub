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
 * The SHA-256 fingerprints of the keys the Android app is signed with:
 * the upload key, and Google Play's app-signing key (Play Console › App
 * integrity › App signing) once known, a line of its own here.
 */
export const ANDROID_CERT_FINGERPRINTS = [
  // Upload key.
  'AB:57:5B:CD:94:42:A9:1C:D0:4C:60:0C:F2:A8:87:E4:6B:25:76:51:2C:5A:16:04:52:AE:10:35:73:5C:0A:58',
]
