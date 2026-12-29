import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { TEST_AGENTS_DIR } from '../../playwright.config'

/**
 * Stand-ins for `claude` and `codex` on this worker's test server
 * (playwright.config.ts looks for agents' programs only in TEST_AGENTS_DIR's
 * `bin`). Each records its arguments in `<program>.log` and, for `mcp add`,
 * writes the agent's config with Church Hub in it, as the real one does;
 * `claude` run headless hands over to fake-claude-stream.mjs and
 * `codex app-server` to fake-codex-app-server.mjs; a
 * failing one says its arguments on stderr and exits 3. Never the real
 * programs, never the developer's own configs.
 */

type Program = 'claude' | 'codex'

const BIN = join(TEST_AGENTS_DIR, 'bin')
/** Claude Code headless (stream-json), played by a Node script beside this one. */
const HELPERS = dirname(fileURLToPath(import.meta.url))
const CLAUDE_STREAM = join(HELPERS, 'fake-claude-stream.mjs')
/** Claude Code in its own terminal, for `talks`. */
const CLAUDE_TERMINAL = join(HELPERS, 'fake-claude-terminal.mjs')
/** Codex's app server, played by another. */
const CODEX_APP_SERVER = join(HELPERS, 'fake-codex-app-server.mjs')
/** Each Codex thread/start's params, as the stand-in got them. */
const CODEX_THREADS = join(BIN, 'codex-threads.jsonl')
const CODEX_RESUMES = join(BIN, 'codex-resumes.jsonl')
const CODEX_SIGNED_OUT = join(BIN, 'codex-signed-out')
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

function unixScript(
  program: Program,
  fails: boolean,
  endsSlowly: boolean,
  talks: boolean,
): string {
  const { dirVar, file, body } = CONFIGS[program]
  const log = join(BIN, `${program}.log`)
  if (fails) {
    return `#!/bin/sh\nprintf '%s\\n' "$*" >> '${log}'\necho "refused: $*" >&2\nexit 3\n`
  }
  return [
    '#!/bin/sh',
    `printf '%s\\n' "$*" >> '${log}'`,
    ...(program === 'claude'
      ? [
          'case "$*" in *"--input-format stream-json"*)',
          `  exec '${process.execPath}' '${CLAUDE_STREAM}' "$@" ;;`,
          'esac',
          ...(talks
            ? [
                `if [ -t 0 ]; then FAKE_AGENTS_BIN='${BIN}' exec '${process.execPath}' '${CLAUDE_TERMINAL}' "$@"; fi`,
              ]
            : []),
        ]
      : [
          'case "$*" in *"app-server")',
          `  FAKE_AGENTS_BIN='${BIN}' exec '${process.execPath}' '${CODEX_APP_SERVER}' "$@" ;;`,
          'esac',
        ]),
    'if [ "$2" = "add" ]; then',
    `  mkdir -p "$${dirVar}"`,
    `  printf '%s\\n' '${body}' > "$${dirVar}/${file}"`,
    ...(endsSlowly
      ? [
          'else',
          "  trap 'sleep 1; exit 0' HUP TERM",
          '  while :; do sleep 0.1; done',
        ]
      : []),
    'fi',
    '',
  ].join('\n')
}

function windowsScript(
  program: Program,
  fails: boolean,
  endsSlowly: boolean,
): string {
  const { dirVar, file, body } = CONFIGS[program]
  const log = join(BIN, `${program}.log`)
  if (fails) {
    return `@echo off\r\necho %*>> "${log}"\r\necho refused: %* 1>&2\r\nexit /b 3\r\n`
  }
  return [
    '@echo off',
    `echo %*>> "${log}"`,
    program === 'claude'
      ? `echo %* | findstr /C:"--input-format stream-json" >nul && ("${process.execPath}" "${CLAUDE_STREAM}" %* & exit /b)`
      : `echo %* | findstr /C:"app-server" >nul && (set "FAKE_AGENTS_BIN=${BIN}" & "${process.execPath}" "${CODEX_APP_SERVER}" %* & exit /b)`,
    // `~`: an argument cmd.exe got in quotes would break the comparison.
    'if "%~2"=="add" (',
    `  if not exist "%${dirVar}%" mkdir "%${dirVar}%"`,
    `  echo ${body}> "%${dirVar}%\\${file}"`,
    // In the block, which cmd.exe reads whole: this file may be another by the end.
    ...(endsSlowly
      ? [
          ') else (',
          `  "${process.execPath}" -e "setInterval(() => {}, 1000)"`,
          '  exit /b',
        ]
      : []),
    ')',
    '',
  ].join('\r\n')
}

/**
 * Puts a stand-in for `program` where the test server looks for it.
 * `endsSlowly`: in a terminal it runs until it is closed, as a real agent
 * does, and takes a second over it (not on Windows, where Church Hub ends it
 * with taskkill, which gives no time). `talks` (Claude Code,
 * not on Windows): in a terminal it takes messages (fake-claude-terminal.mjs).
 */
export function installFakeAgent(
  program: Program,
  { fails = false, endsSlowly = false, talks = false } = {},
) {
  mkdirSync(BIN, { recursive: true })
  const path = join(BIN, isWindows ? `${program}.cmd` : program)
  const script = isWindows
    ? windowsScript(program, fails, endsSlowly)
    : unixScript(program, fails, endsSlowly, talks)
  writeFileSync(path, script, { mode: 0o755 })
}

/**
 * What the stand-in for `program` was run with, one call per line. On
 * Windows `echo %*` logs the quotes cmd.exe's command line put around an
 * argument with a space: dropped, as an agent's arguments hold none.
 */
export function fakeAgentCalls(program: Program): string[] {
  const log = join(BIN, `${program}.log`)
  if (!existsSync(log)) return []
  const calls = readFileSync(log, 'utf8').split(/\r?\n/).filter(Boolean)
  return isWindows ? calls.map((call) => call.replaceAll('"', '')) : calls
}

/** What the stand-in Claude Code that `talks` did in its terminal, a line each. */
export function fakeClaudeTerminal(): string[] {
  const log = join(BIN, 'claude-terminal.log')
  if (!existsSync(log)) return []
  return readFileSync(log, 'utf8').split('\n').filter(Boolean)
}

/** The params of each thread the stand-in Codex app server was asked to start. */
export function fakeCodexThreads(): Record<string, unknown>[] {
  if (!existsSync(CODEX_THREADS)) return []
  return readFileSync(CODEX_THREADS, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line))
}

/** The params of each thread the stand-in Codex app server was asked to resume. */
export function fakeCodexResumes(): Record<string, unknown>[] {
  if (!existsSync(CODEX_RESUMES)) return []
  return readFileSync(CODEX_RESUMES, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line))
}

function jsonLines<T>(path: string): T[] {
  if (!existsSync(path)) return []
  return readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line) as T)
}

interface FakeCodexEar {
  /** Who is signed in; null: nobody. */
  account?: 'chatgpt' | 'apiKey' | null
  /** Whether one of its models takes sound in. */
  audio?: boolean
  /** What OpenAI answers instead of hearing the clip. */
  refuses?: string
  says?: string
}

/** What the stand-in Codex's ear is (fake-codex-ear.mjs); signed in with ChatGPT and able to hear unless told otherwise. */
export function setFakeCodexEar(ear: FakeCodexEar) {
  writeFileSync(join(BIN, 'codex-ear.json'), JSON.stringify(ear))
}

/** The person finishes "Sign in with ChatGPT" on the page the stand-in Codex opened. */
export function finishFakeCodexSignIn() {
  writeFileSync(join(BIN, 'codex-signs-in'), '')
}

/** Each clip the stand-in Codex was given to hear. */
export function fakeCodexHeard() {
  return jsonLines<{
    thread: Record<string, unknown>
    text: string
    bytes: number
    keys: string[]
  }>(join(BIN, 'codex-heard.jsonl'))
}

/** The `-c` overrides the stand-in Codex was started with, one list per start. */
export function fakeCodexOverrides() {
  return jsonLines<string[]>(join(BIN, 'codex-overrides.jsonl'))
}

/** The stand-in Codex can't start a thread (not signed in) while `out`. */
export function signOutFakeCodex(out: boolean) {
  if (out) writeFileSync(CODEX_SIGNED_OUT, '')
  else rmSync(CODEX_SIGNED_OUT, { force: true })
}

/** Writes an agent's config as if Church Hub were registered in it by hand, after the person's own lines (`own`). */
export function writeFakeAgentConfig(program: Program, own = '') {
  const { file, body } = CONFIGS[program]
  // The folders playwright.config.ts gives CLAUDE_CONFIG_DIR and CODEX_HOME.
  const dir = join(TEST_AGENTS_DIR, program)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, file), `${own}${body}\n`)
}

/** No agent installed or connected: the stand-ins, their logs and configs gone. */
export function removeFakeAgents() {
  rmSync(TEST_AGENTS_DIR, { recursive: true, force: true })
}
