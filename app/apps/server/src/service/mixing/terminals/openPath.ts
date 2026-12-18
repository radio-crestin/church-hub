import { execFile } from 'node:child_process'
import { statSync } from 'node:fs'
import { dirname, extname, isAbsolute } from 'node:path'

import { requireShellRunner } from './access/requireShellRunner'
import type { TerminalCaller } from './access/TerminalCaller'
import { TerminalError } from './TerminalError'

/** Files opened in their app; anything else (a program, an unknown type) is shown in its folder. */
const VIEWABLE = new Set([
  'md',
  'txt',
  'log',
  'json',
  'jsonl',
  'toml',
  'yaml',
  'yml',
  'csv',
  'tsv',
  'scn',
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'wav',
  'aif',
  'aiff',
  'flac',
  'mp3',
  'm4a',
])

/**
 * Folders macOS runs rather than shows (an app, an installer, a plug-in):
 * they are revealed in Finder, never opened.
 */
const BUNDLES = new Set([
  'app',
  'bundle',
  'pkg',
  'mpkg',
  'framework',
  'plugin',
  'kext',
  'prefpane',
  'appex',
  'xpc',
  'workflow',
])

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(command, args, { timeout: 10_000, windowsHide: true }, (error) => {
      // Explorer exits with 1 even when it opened the path.
      if (error && process.platform !== 'win32') reject(error)
      else resolve()
    })
  })
}

function opener(path: string, reveal: boolean): [string, string[]] {
  if (process.platform === 'darwin') {
    return ['open', reveal ? ['-R', path] : [path]]
  }
  if (process.platform === 'win32') {
    return ['explorer', reveal ? [`/select,${path}`] : [path]]
  }
  // Linux file managers have no common "select this file": open its folder.
  return ['xdg-open', [reveal ? dirname(path) : path]]
}

/**
 * A path a terminal printed, on this computer (AI Mixing's open_path): a
 * folder or a viewable file opens; anything else (a program, an app or
 * installer bundle) is shown in its folder.
 */
export async function openPath(
  path: unknown,
  caller: TerminalCaller,
): Promise<'opened' | 'revealed'> {
  requireShellRunner(caller, 'Opening a path')
  if (typeof path !== 'string') throw new TerminalError('path is a string')
  if (!isAbsolute(path)) throw new TerminalError('Not a full path')
  let stats
  try {
    stats = statSync(path)
  } catch {
    throw new TerminalError(`There is no ${path}`, 404)
  }
  const extension = extname(path).slice(1).toLowerCase()
  const executable = process.platform !== 'win32' && (stats.mode & 0o111) !== 0
  const open = stats.isDirectory()
    ? !BUNDLES.has(extension)
    : VIEWABLE.has(extension) && !executable
  const [command, args] = opener(path, !open)
  await run(command, args)
  return open ? 'opened' : 'revealed'
}
