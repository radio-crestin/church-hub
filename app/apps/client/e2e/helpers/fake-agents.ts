import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { TEST_AGENTS_DIR } from '../../playwright.config'

/**
 * Stand-ins for `claude` and `codex` on this worker's test server
 * (playwright.config.ts looks for agents' programs only in TEST_AGENTS_DIR's
 * `bin`). Each records its arguments in `<program>.log` and, for `mcp add`,
 * writes the agent's config with Church Hub in it, as the real one does; a
 * failing one says its arguments on stderr and exits 3. Never the real
 * programs, never the developer's own configs.
 */

type Program = 'claude' | 'codex'

const BIN = join(TEST_AGENTS_DIR, 'bin')
const isWindows = process.platform === 'win32'

/** The config `mcp add` writes, relative to its folder variable. */
const CONFIGS: Record<Program, { dirVar: string; file: string; body: string }> =
  {
    claude: {
      dirVar: 'CLAUDE_CONFIG_DIR',
      file: '.claude.json',
      body: '{"mcpServers":{"church-hub":{"type":"http"}}}',
    },
    codex: {
      dirVar: 'CODEX_HOME',
      file: 'config.toml',
      body: '[mcp_servers.church-hub]',
    },
  }

function unixScript(program: Program, fails: boolean): string {
  const { dirVar, file, body } = CONFIGS[program]
  const log = join(BIN, `${program}.log`)
  if (fails) {
    return `#!/bin/sh\nprintf '%s\\n' "$*" >> '${log}'\necho "refused: $*" >&2\nexit 3\n`
  }
  return [
    '#!/bin/sh',
    `printf '%s\\n' "$*" >> '${log}'`,
    'if [ "$2" = "add" ]; then',
    `  mkdir -p "$${dirVar}"`,
    `  printf '%s\\n' '${body}' > "$${dirVar}/${file}"`,
    'fi',
    '',
  ].join('\n')
}

function windowsScript(program: Program, fails: boolean): string {
  const { dirVar, file, body } = CONFIGS[program]
  const log = join(BIN, `${program}.log`)
  if (fails) {
    return `@echo off\r\necho %*>> "${log}"\r\necho refused: %* 1>&2\r\nexit /b 3\r\n`
  }
  return [
    '@echo off',
    `echo %*>> "${log}"`,
    'if "%2"=="add" (',
    `  if not exist "%${dirVar}%" mkdir "%${dirVar}%"`,
    `  echo ${body}> "%${dirVar}%\\${file}"`,
    ')',
    '',
  ].join('\r\n')
}

/** Puts a stand-in for `program` where the test server looks for it. */
export function installFakeAgent(program: Program, { fails = false } = {}) {
  mkdirSync(BIN, { recursive: true })
  const path = join(BIN, isWindows ? `${program}.cmd` : program)
  const script = isWindows
    ? windowsScript(program, fails)
    : unixScript(program, fails)
  writeFileSync(path, script, { mode: 0o755 })
}

/** What the stand-in for `program` was run with, one call per line. */
export function fakeAgentCalls(program: Program): string[] {
  const log = join(BIN, `${program}.log`)
  if (!existsSync(log)) return []
  return readFileSync(log, 'utf8').split(/\r?\n/).filter(Boolean)
}

/** Writes an agent's config as if Church Hub were registered in it by hand. */
export function writeFakeAgentConfig(program: Program) {
  const { file, body } = CONFIGS[program]
  // The folders playwright.config.ts gives CLAUDE_CONFIG_DIR and CODEX_HOME.
  const dir = join(TEST_AGENTS_DIR, program)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, file), `${body}\n`)
}

/** No agent installed or connected: the stand-ins, their logs and configs gone. */
export function removeFakeAgents() {
  rmSync(TEST_AGENTS_DIR, { recursive: true, force: true })
}
