import type { Update } from '@tauri-apps/plugin-updater'

/**
 * Whether an update is the version already running, built for Apple silicon:
 * the shell offers the same version again only to the Intel version it finds
 * running through Rosetta (tauri/src/updater_plugin.rs).
 */
export const isMoveToAppleSilicon = (
  update: Pick<Update, 'version' | 'currentVersion'>,
): boolean => update.version === update.currentVersion
