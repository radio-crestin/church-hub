// A stand-in for Claude Code headless (`--input-format stream-json`), run
// by fake-agents.ts' `claude` under Node. It answers each message the way
// the Agent SDK protocol does, from a word in it ("review" first, since a
// Mix review's prompt names a playbook and asks with ask_user):
// - "ask": runs Bash after a permission prompt (can_use_tool), then says
//   whether it was allowed and what "Allow always" gave it ("ask long": a
//   command too long for one line; "ask outside": one that reaches outside
//   the session's folder, which Claude Code asks for again whatever its rules);
// - "install <package>": Church Hub's python_install, after a prompt where the
//   `--settings` it was started with say that tool asks;
// - "question": asks AskUserQuestion and says the answer it got;
// - "slow": works until it is interrupted;
// - "effort": says the level it thinks at: `--effort`, or what it was told since;
// - "files": says which files and pictures it was given;
// - "mix": pans channel 5 through Church Hub's mixing tool, as itself;
// - "review": as a Mix review would: reads which tools it has, pans channel
//   5, or, where that is refused (the person approves each change), proposes
//   it with proposal_save, saying in the evidence what Church Hub answered;
// - "hear <captureId>": hears track 1 with audio_hear, then proposes a cut
//   with what it heard as the evidence (or says it was refused);
// - "listen to channel <n>": listens to it alone with audio_listen and says
//   what the tool told it;
// - "playbook": starts power-up, reports its step 1 done, then asks the
//   user about step 2 with ask_user and a checklist, in its own Church Hub chat;
// - "micui", "showui", "customui", "escapeui", "brokenui": asks with a
//   component (or shows one), saying what Church Hub answered
//   (fake-question-ui.mjs);
// - anything else: echoes it back in Markdown.
// It keeps a transcript where Claude Code does, so `--resume` finds it.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

import { questionUiCall } from './fake-question-ui.mjs'

const args = process.argv.slice(2)
const flag = (name) => {
  const at = args.indexOf(name)
  return at >= 0 ? args[at + 1] : undefined
}
const sessionId = flag('--session-id') ?? flag('--resume') ?? 'no-session'
const dir = join(
  process.env.CLAUDE_CONFIG_DIR ?? '.',
  'projects',
  process.cwd().replace(/[^a-zA-Z0-9]/g, '-'),
)
mkdirSync(dir, { recursive: true })
const transcript = join(dir, `${sessionId}.jsonl`)

/**
 * A mixing tool through Church Hub's REST twin of its MCP tools, at the URL
 * and with the token the session's MCP config names, so the change is the
 * agent's own, as a real Claude Code's would be.
 */
const church = () => {
  const config = JSON.parse(readFileSync(flag('--mcp-config'), 'utf8'))
  const server = config.mcpServers['church-hub']
  // The config's headers, `${VAR}` read from the environment as Claude Code does.
  const headers = Object.fromEntries(
    Object.entries(server.headers).map(([key, value]) => [
      key,
      value.replace(/\$\{(\w+)\}/g, (_, name) => process.env[name] ?? ''),
    ]),
  )
  return { url: server.url, headers }
}
const callTool = (name, input) => {
  const { url, headers } = church()
  return fetch(new URL(`/api/mixing/tools/${name}`, url), {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
}
/** The tools Church Hub lists for this session, by name. */
const toolNames = async () => {
  const { url, headers } = church()
  const res = await fetch(new URL('/api/mixing/tools', url), { headers })
  return (await res.json()).data.map((tool) => tool.name)
}

let n = 0
const uuid = () => `fake-${Date.now()}-${n++}`
const out = (message) => process.stdout.write(`${JSON.stringify(message)}\n`)
const keep = (message) =>
  appendFileSync(transcript, `${JSON.stringify(message)}\n`)

const say = (text) => {
  const message = {
    type: 'assistant',
    uuid: uuid(),
    session_id: sessionId,
    parent_tool_use_id: null,
    message: { id: uuid(), content: [{ type: 'text', text }] },
  }
  out(message)
  keep(message)
}
const toolUse = (id, name, input) =>
  out({
    type: 'assistant',
    uuid: uuid(),
    session_id: sessionId,
    parent_tool_use_id: null,
    message: { id: uuid(), content: [{ type: 'tool_use', id, name, input }] },
  })
const toolResult = (id, content, isError) =>
  out({
    type: 'user',
    uuid: uuid(),
    session_id: sessionId,
    parent_tool_use_id: null,
    message: {
      content: [
        { type: 'tool_result', tool_use_id: id, content, is_error: isError },
      ],
    },
  })
const done = (subtype = 'success') =>
  out({
    type: 'result',
    subtype,
    is_error: subtype !== 'success',
    duration_ms: 1200,
    uuid: uuid(),
    session_id: sessionId,
  })

/** Control requests waiting for the host's answer, by request id. */
const waiting = new Map()
const ask = (request) =>
  new Promise((resolve) => {
    const requestId = uuid()
    waiting.set(requestId, resolve)
    out({ type: 'control_request', request_id: requestId, request })
  })
let interrupted = null
let effort = flag('--effort')

async function answer(text, content) {
  const uiCall = questionUiCall(text, () => church().url)
  if (uiCall) {
    const [name, input] = uiCall
    const res = await callTool(name, input)
    say(`${name}: ${await res.text()}`)
    done()
    return
  }
  const listen = /\blisten to channel (\d+)/.exec(text)
  if (listen) {
    const input = { sources: [{ channel: Number(listen[1]) }], seconds: 2 }
    toolUse('tool-9', 'mcp__church-hub__audio_listen', input)
    const res = await callTool('audio_listen', input)
    const body = await res.text()
    toolResult('tool-9', body, !res.ok)
    say(res.ok ? JSON.parse(body).data.listeningTo[0].what : body)
    done()
    return
  }
  const hear = /\bhear (cap-[\w-]+)/.exec(text)
  if (hear) {
    const input = {
      captureId: hear[1],
      track: 1,
      question: 'Is it muddy?',
      seconds: 3,
    }
    toolUse('tool-6', 'mcp__church-hub__audio_hear', input)
    const res = await callTool('audio_hear', input)
    const body = await res.text()
    toolResult('tool-6', body, !res.ok)
    if (!res.ok) {
      say(`audio_hear was refused (${res.status}).`)
      done()
      return
    }
    const { heard, answer: said } = JSON.parse(body).data
    const proposal = {
      reason: 'Cut the low mids on channel 1',
      evidence: `${heard} heard: ${said}`,
      changes: [{ target: 'channel:1', param: 'mix/pan', value: -10 }],
    }
    toolUse('tool-7', 'mcp__church-hub__proposal_save', proposal)
    const proposed = await callTool('proposal_save', proposal)
    toolResult('tool-7', await proposed.text(), !proposed.ok)
    say(`I **heard** it through ${heard} and proposed a fix.`)
    done()
    return
  }
  if (/\breview\b/.test(text)) {
    const listed = (await toolNames()).includes('mixing_channels')
    const pan = {
      channels: [{ target: 'channel:5', pan: -20 }],
      reason: 'Pan channel 5 a little to the left',
    }
    toolUse('tool-4', 'mcp__church-hub__mixing_channels', pan)
    const tried = await callTool('mixing_channels', pan)
    toolResult('tool-4', await tried.text(), !tried.ok)
    if (tried.ok) {
      say('I **panned** channel 5 a little to the left.')
      done()
      return
    }
    const proposal = {
      reason: 'Pan channel 5 a little to the left',
      evidence: `mixing_channels answered ${tried.status}; listed: ${listed}`,
      changes: [{ target: 'channel:5', param: 'mix/pan', value: -20 }],
    }
    toolUse('tool-5', 'mcp__church-hub__proposal_save', proposal)
    const proposed = await callTool('proposal_save', proposal)
    const answer = await proposed.text()
    toolResult('tool-5', answer, !proposed.ok)
    say(
      proposed.ok
        ? `Church Hub refused my write (${tried.status}), so I **proposed** it instead.`
        : `proposal_save failed: ${answer}`,
    )
    done()
    return
  }
  // `tool <name> <json>`: any of Church Hub's tools, as asked.
  const asked = /\btool (\w+) (\{.*\})/.exec(text)
  if (asked) {
    const [, name, json] = asked
    const input = JSON.parse(json)
    toolUse('tool-9', `mcp__church-hub__${name}`, input)
    const res = await callTool(name, input)
    toolResult('tool-9', await res.text(), !res.ok)
    say(`${name} answered ${res.status}.`)
    done()
    return
  }
  if (/\blook\b/.test(text)) {
    toolUse('tool-8', 'mcp__church-hub__osc_get_state', {})
    const res = await callTool('osc_get_state', {})
    toolResult('tool-8', await res.text(), !res.ok)
    say('I looked at the mixer and changed nothing.')
    done()
    return
  }
  if (/\bplaybook\b/.test(text)) {
    const steps = [
      [
        'playbook_progress',
        { playbookId: 'power-up', step: 1, status: 'running' },
      ],
      [
        'playbook_progress',
        {
          playbookId: 'power-up',
          step: 1,
          status: 'step-done',
          note: 'Everything is on, the amps last.',
        },
      ],
      [
        'ask_user',
        {
          question: 'Is the console on and on the network?',
          header: 'Console',
          options: [
            {
              label: 'Yes, connect to it (Recommended)',
              description: 'I connect and read its state.',
            },
            { label: 'Not yet', description: 'I wait until it is on.' },
          ],
          ui: {
            type: 'checklist',
            items: [
              { label: 'Console on' },
              { label: 'Network cable in', detail: 'The port marked Remote' },
            ],
          },
          playbookId: 'power-up',
          step: 2,
        },
      ],
    ]
    for (const [name, input] of steps) {
      const res = await callTool(name, input)
      if (!res.ok) {
        say(`${name} failed: ${await res.text()}`)
        done()
        return
      }
    }
    say('I asked you about the console.')
    done()
    return
  }
  if (/\beffort\b/.test(text)) {
    say(`Effort: ${effort}`)
    done()
    return
  }
  if (/\bslow\b/.test(text)) {
    say('Working on it…')
    await new Promise((resolve) => {
      interrupted = resolve
    })
    done('error_during_execution')
    return
  }
  const install = /\binstall (\S+)/.exec(text)
  if (install) {
    const name = 'mcp__church-hub__python_install'
    const input = { packages: [install[1]] }
    const settings = flag('--settings')
    const asks =
      settings !== undefined &&
      JSON.parse(readFileSync(settings, 'utf8')).permissions.ask.includes(name)
    toolUse('tool-10', name, input)
    const reply = asks
      ? await ask({
          subtype: 'can_use_tool',
          tool_name: name,
          input,
          tool_use_id: 'tool-10',
          permission_suggestions: [
            {
              type: 'addRules',
              rules: [{ toolName: name }],
              behavior: 'allow',
              destination: 'localSettings',
            },
          ],
        })
      : { behavior: 'allow' }
    const allowed = reply.behavior === 'allow'
    toolResult('tool-10', allowed ? 'installing' : reply.message, !allowed)
    say(allowed ? 'It is being installed.' : "Then I won't install it.")
    done()
    return
  }
  if (/\bask\b/.test(text)) {
    const command = /\blong\b/.test(text)
      ? `echo ${'church '.repeat(80)}&& echo the-end`
      : 'echo church-42'
    const outside = /\boutside\b/.test(text)
    toolUse('tool-1', 'Bash', { command })
    const reply = await ask({
      subtype: 'can_use_tool',
      tool_name: 'Bash',
      input: { command },
      tool_use_id: 'tool-1',
      ...(outside && { blocked_path: '/elsewhere/church.txt' }),
      // As Claude Code 2.1.358 suggests them.
      permission_suggestions: [
        {
          type: 'addRules',
          rules: [{ toolName: 'Bash', ruleContent: command }],
          behavior: 'allow',
          destination: 'localSettings',
        },
        { type: 'setMode', mode: 'acceptEdits', destination: 'session' },
      ],
    })
    if (reply.behavior === 'allow') {
      toolResult('tool-1', 'church-42', false)
      say(
        reply.updatedPermissions
          ? `Ran it, and I may from now on: ${JSON.stringify(reply.updatedPermissions)}`
          : 'Ran it.',
      )
    } else {
      toolResult('tool-1', reply.message, true)
      say("Fine, I won't.")
    }
    done()
    return
  }
  if (/\bmix\b/.test(text)) {
    const input = {
      channels: [{ target: 'channel:5', pan: -20 }],
      reason: 'Pan channel 5 a little to the left',
    }
    toolUse('tool-3', 'mcp__church-hub__mixing_channels', input)
    const res = await callTool('mixing_channels', input)
    toolResult('tool-3', await res.text(), !res.ok)
    say(
      res.ok
        ? 'I panned channel 5 a little to the **left**.'
        : 'The mixer refused it.',
    )
    done()
    return
  }
  if (/\bquestion\b/.test(text)) {
    const reply = await ask({
      subtype: 'can_use_tool',
      tool_name: 'AskUserQuestion',
      input: {
        questions: [
          {
            question: 'Which mix?',
            header: 'Mix',
            multiSelect: false,
            options: [
              { label: 'Sunday', description: 'The morning service' },
              { label: 'Youth', description: 'Friday evening' },
            ],
          },
        ],
      },
      tool_use_id: 'tool-2',
    })
    say(`You chose ${reply.updatedInput.answers['Which mix?']}.`)
    done()
    return
  }
  if (/\bfiles\b/.test(text)) {
    const pictures = content.filter((block) => block.type === 'image').length
    say(
      `I got ${text.split('\n').filter((line) => line.startsWith('- ')).length} files and ${pictures} pictures.`,
    )
    done()
    return
  }
  say(`**Echo:** ${text}`)
  done()
}

out({
  type: 'system',
  subtype: 'init',
  session_id: sessionId,
  uuid: uuid(),
})

createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const message = JSON.parse(line)
  if (message.type === 'control_response') {
    const resolve = waiting.get(message.response.request_id)
    waiting.delete(message.response.request_id)
    resolve?.(message.response.response)
    return
  }
  if (message.type === 'control_request') {
    if (message.request.subtype === 'apply_flag_settings') {
      effort = message.request.settings.effortLevel
    }
    if (message.request.subtype === 'interrupt') {
      out({
        type: 'control_response',
        response: {
          subtype: 'success',
          request_id: message.request_id,
          response: {},
        },
      })
      interrupted?.()
      interrupted = null
    }
    return
  }
  if (message.type === 'user') {
    const content = message.message.content
    const text = content.find((block) => block.type === 'text')?.text ?? ''
    keep({
      type: 'user',
      uuid: uuid(),
      session_id: sessionId,
      message: { role: 'user', content: text },
    })
    void answer(text, content)
  }
})
