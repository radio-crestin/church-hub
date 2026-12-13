/**
 * The Android SDK, NDK and JDK the build needs, defaulting to Android
 * Studio's layout on macOS when the environment doesn't name them.
 */
import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const STUDIO_JDK = '/Applications/Android Studio.app/Contents/jbr/Contents/Home'

function newestNdk(sdk: string): string {
  const versions = readdirSync(join(sdk, 'ndk')).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  )
  const newest = versions.at(-1)
  if (!newest)
    throw new Error(`No NDK in ${sdk}/ndk: install one with the SDK Manager.`)
  return join(sdk, 'ndk', newest)
}

export function androidEnv(): NodeJS.ProcessEnv {
  const sdk = process.env.ANDROID_HOME ?? join(homedir(), 'Library/Android/sdk')
  if (!existsSync(sdk))
    throw new Error(`No Android SDK at ${sdk}: set ANDROID_HOME.`)
  return {
    ...process.env,
    ANDROID_HOME: sdk,
    NDK_HOME: process.env.NDK_HOME ?? newestNdk(sdk),
    JAVA_HOME: process.env.JAVA_HOME ?? STUDIO_JDK,
  }
}
