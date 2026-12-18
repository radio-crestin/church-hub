import { listScenes } from '../../scenes/listScenes'
import type { MixerConfiguration } from '../types'

/** A console's saved configurations, by name. */
export function listConsoleConfigurations(
  consoleId: string,
): MixerConfiguration[] {
  return listScenes({ kind: 'configuration', consoleId })
    .map(({ id, name, createdAt, updatedAt }) => ({
      id,
      name,
      createdAt,
      updatedAt,
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
}
