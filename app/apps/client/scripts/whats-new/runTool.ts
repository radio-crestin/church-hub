import { execFile, spawnSync } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

/** Runs a command, off the main thread; its error output when it fails. */
export async function runTool(
  command: string,
  args: string[],
  timeout = 180_000,
): Promise<string> {
  const { stdout } = await run(command, args, { timeout })
  return stdout
}

/** What a computer needs to make the videos, and doesn't have. */
export function missingTools(): string[] {
  const TOOLS = { ffmpeg: '-version', ffprobe: '-version', uv: '--version' }
  return Object.entries(TOOLS)
    .filter(([tool, flag]) => spawnSync(tool, [flag]).status !== 0)
    .map(([tool]) => tool)
}
