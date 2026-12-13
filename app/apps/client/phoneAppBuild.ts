/**
 * The phone app (Tauri's iOS and Android builds, `bun run build:phone`):
 * the desktop app's client, whose guest and demo servers read the built-in
 * themes' and gallery's files from the public web app on the hub instead
 * of bundling them (themeBackgroundsBuild.ts).
 */
export const isPhoneAppBuild = process.env.VITE_PHONE_APP === '1'
