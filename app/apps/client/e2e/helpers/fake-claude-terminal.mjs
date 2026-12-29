// A stand-in for Claude Code in its own terminal, run by fake-agents.ts'
// `claude` with `talks`. Each line typed is a message: it keeps the talk
// where Claude Code does, and after each calls the `Stop` hook of the
// session's plugin folder (hooks/hooks.json) the way the real one does.
// "/clear" goes on as a new session, "/effort <level>" thinks that much. What
// it did goes in `claude-terminal.log` too (fakeClaudeTerminal): a page draws
// a terminal where no test can read it.
import { randomUUID } from 'node:crypto'
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

const args = process.argv.slice(2)
const flag = (name) =>
  args.includes(name) ? args[args.indexOf(name) + 1] : undefined
let sessionId = flag('--resume') ?? flag('--session-id')
let effort = flag('--effort')

const folder = join(
  process.env.CLAUDE_CONFIG_DIR ?? '.',
  'projects',
  process.cwd().replace(/[^a-zA-Z0-9]/g, '-'),
)

async function stopHook() {
  const { hooks } = JSON.parse(
    readFileSync(join(flag('--plugin-dir'), 'hooks', 'hooks.json'), 'utf8'),
  )
  const { url, headers, allowedEnvVars } = hooks.Stop[0].hooks[0]
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      Authorization: headers.Authorization.replace(/\$(\w+)/, (_, name) =>
        allowedEnvVars.includes(name) ? process.env[name] : '',
      ),
    },
    body: JSON.stringify({
      hook_event_name: 'Stop',
      session_id: sessionId,
      effort: { level: effort },
    }),
  })
  return res.status
}

const said = (text) => {
  process.stdout.write(`${text}\r\n`)
  appendFileSync(
    join(process.env.FAKE_AGENTS_BIN, 'claude-terminal.log'),
    `${text}\n`,
  )
}

said('ready')
createInterface({ input: process.stdin }).on('line', async (line) => {
  const text = line.trim()
  if (text === '/clear') {
    sessionId = randomUUID()
    said('cleared')
    return
  }
  if (text.startsWith('/effort ')) {
    effort = text.slice('/effort '.length)
    said(`effort is ${effort}`)
    return
  }
  mkdirSync(folder, { recursive: true })
  appendFileSync(
    join(folder, `${sessionId}.jsonl`),
    `${JSON.stringify({
      type: 'user',
      uuid: randomUUID(),
      session_id: sessionId,
      message: { role: 'user', content: text },
    })}\n`,
  )
  said(`${text}: hook ${await stopHook()}`)
})
