import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

import { lanAccessFile } from './lanAccessFile'
import { createLogger } from '../../utils/logger'
import { getDatabasePath } from '../../utils/paths'

const logger = createLogger('lan-access')

let on: boolean | undefined

/**
 * Off on a new install, so the app stays on this machine and the operating
 * system asks for nothing until the first link for a device on the network.
 * An install that already has a database (from before LAN access was asked
 * for) starts with it on, so the phones it paired keep reaching it.
 */
function firstValue(): boolean {
  const existingInstall = existsSync(getDatabasePath())
  writeLanAccess(existingInstall)
  return existingInstall
}

function readLanAccess(): boolean {
  const file = lanAccessFile()
  if (!existsSync(file)) return firstValue()
  try {
    return JSON.parse(readFileSync(file, 'utf-8')).on === true
  } catch (error) {
    logger.warning(`Unreadable ${file}, LAN access stays off: ${error}`)
    return false
  }
}

function writeLanAccess(value: boolean): void {
  const file = lanAccessFile()
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify({ on: value })}\n`)
}

/** Whether devices on the church network may reach this computer. */
export function isLanAccessOn(): boolean {
  on ??= readLanAccess()
  return on
}

export function setLanAccessOn(): void {
  if (isLanAccessOn()) return
  writeLanAccess(true)
  on = true
}
