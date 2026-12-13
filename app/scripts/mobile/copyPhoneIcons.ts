/**
 * Puts the app icons (DESIGN.md › App icons, rendered in tauri/icons/ios and
 * tauri/icons/android) into the generated phone projects. `tauri ios init`
 * and `tauri android init` write Tauri's template icons, and nothing else
 * replaces them in gen/, so the phone configs run this before every mobile
 * dev and build, and the init scripts right after init.
 *
 * Usage, from app/: bun scripts/mobile/copyPhoneIcons.ts
 */
import { cpSync, existsSync } from 'node:fs'
import { join } from 'node:path'

import { TAURI_DIR } from './run'

const PHONE_ICONS = [
  { from: 'icons/ios', to: 'gen/apple/Assets.xcassets/AppIcon.appiconset' },
  { from: 'icons/android', to: 'gen/android/app/src/main/res' },
]

for (const { from, to } of PHONE_ICONS) {
  const project = join(TAURI_DIR, to)
  if (!existsSync(project)) continue
  cpSync(join(TAURI_DIR, from), project, { recursive: true })
  console.log(`App icons: ${from} copied into ${to}`)
}
