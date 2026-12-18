import { errorBody, json, security } from './mixing-schemas'

const tags = ['Mixing terminals']

const data = (schema: object) =>
  json({ type: 'object', properties: { data: schema } })

const terminal = {
  type: 'object',
  properties: {
    id: { type: 'string', example: 'tm1abcd' },
    agent: { type: 'string', enum: ['claude-code', 'codex', 'shell'] },
    label: { type: 'string', example: 'Claude Code 1' },
    sessionDir: {
      type: 'string',
      description:
        "The session's own folder: the MCP config and the know-how commands.",
    },
    cwd: {
      type: 'string',
      description: "Where it runs: the session's folder or the one chosen.",
    },
    createdAt: { type: 'integer' },
    cols: { type: 'integer' },
    rows: { type: 'integer' },
    running: { type: 'boolean' },
    exitCode: { type: ['integer', 'null'] },
    error: {
      type: ['string', 'null'],
      description: 'Why it could not start, when it could not.',
    },
    viewers: { type: 'integer', description: 'How many are attached now.' },
  },
}

const idParam = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string', pattern: '^t[a-z0-9]+$' },
}

const error = (description: string) => ({ description, content: errorBody })

export const mixingTerminalsPaths = {
  '/api/mixing/terminals': {
    get: {
      tags,
      summary: 'The terminals',
      description:
        "Every terminal, oldest first, and whether this caller may start and type in them (`canRun`: an administrator (a super admin or this computer's own window) holding `mixing.terminals_run`; never the agent token). Needs `mixing.terminals_watch` or `mixing.terminals_run`.",
      security,
      responses: {
        '200': {
          description: 'The terminals',
          content: data({
            type: 'object',
            properties: {
              terminals: { type: 'array', items: terminal },
              canRun: { type: 'boolean' },
            },
          }),
        },
      },
    },
    post: {
      tags,
      summary: 'Start a terminal',
      description:
        "Creates a session folder (Claude Code's `church-hub.mcp.json` and know-how plugin, Codex's `AGENTS.md` and skills), then runs the agent or this computer's shell in a PTY there, or in `folder`. Every terminal gets the agent token in `CHURCH_HUB_AGENT_TOKEN`, never in a file. A terminal runs a shell on this computer, so only an administrator (a super admin or this computer's own window) holding `mixing.terminals_run`; never the agent token may start one.",
      security,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['agent'],
              properties: {
                agent: {
                  type: 'string',
                  enum: ['claude-code', 'codex', 'shell'],
                },
                folder: {
                  type: ['string', 'null'],
                  description:
                    "A folder to work in (a full path); null works in the session's own.",
                },
                permissions: {
                  type: 'string',
                  enum: ['ask', 'edits', 'full'],
                  default: 'edits',
                  description:
                    'What the agent may do without asking; mixing tools never ask. Ignored by the shell.',
                },
                cols: { type: 'integer', default: 100 },
                rows: { type: 'integer', default: 30 },
              },
            },
          },
        },
      },
      responses: {
        '201': { description: 'It started', content: data(terminal) },
        '400': error("The agent isn't installed, or the folder doesn't exist"),
        '403': error('Not an administrator holding `mixing.terminals_run`'),
        '409': error('Too many terminals run at once'),
      },
    },
  },
  '/api/mixing/terminals/agents': {
    get: {
      tags,
      summary: 'Which agents this computer can run',
      description:
        "Claude Code (`claude`) and Codex (`codex`) when found on this computer's PATH, and its shell. Needs `mixing.terminals_run`.",
      security,
      responses: {
        '200': {
          description: 'The agents',
          content: data({
            type: 'array',
            items: {
              type: 'object',
              properties: {
                agent: { type: 'string' },
                program: { type: ['string', 'null'] },
                available: { type: 'boolean' },
                label: { type: ['string', 'null'] },
              },
            },
          }),
        },
      },
    },
  },
  '/api/mixing/terminals/{id}/ticket': {
    post: {
      tags,
      summary: "A ticket to attach to a terminal's socket",
      description:
        'A one-time ticket (60 s) for `GET /ws/terminal?ticket=&cols=&rows=&from=`, a WebSocket: binary frames carry the output (and input); text frames carry JSON. The server sends `hello` (`offset`, `reset`, `live`, `cols`, `rows`, `yours`, `canInput`, `running`, `exitCode`, `windowsPty`), the scrollback since `from` (or all it holds after a reset), then live output, `size`, `exit`, `closed` and `replaced`. The viewer sends `{t:"input",data}`, `{t:"resize",cols,rows}` and `{t:"activate"}`; the PTY takes the size of the viewer used last. Output streams only to attached viewers, and nothing typed or printed is logged. When `canRun` (an administrator holding `mixing.terminals_run`) the viewer may type; with only `mixing.terminals_watch` it watches read-only. A socket without a valid ticket is refused (403).',
      security,
      parameters: [idParam],
      responses: {
        '200': {
          description: 'The ticket',
          content: data({
            type: 'object',
            properties: {
              ticket: { type: 'string' },
              canInput: { type: 'boolean' },
            },
          }),
        },
        '404': error('No such terminal'),
      },
    },
  },
  '/api/mixing/terminals/{id}/restart': {
    post: {
      tags,
      summary: 'Run a terminal again',
      description:
        "Ends its program and runs it again in its place, with the same folder and label; its viewers get `replaced` and attach again. Only an administrator (a super admin or this computer's own window) holding `mixing.terminals_run`; never the agent token.",
      security,
      parameters: [idParam],
      responses: {
        '200': { description: 'It runs again', content: data(terminal) },
        '403': error('Not an administrator holding `mixing.terminals_run`'),
        '404': error('No such terminal'),
      },
    },
  },
  '/api/mixing/terminals/{id}': {
    delete: {
      tags,
      summary: 'Close a terminal',
      description:
        'Ends its program (SIGHUP to its process group, SIGKILL after 0.5 s) and takes it off the list; its viewers get `closed`. Needs `mixing.terminals_run`.',
      security,
      parameters: [idParam],
      responses: {
        '204': { description: 'Closed' },
        '403': error('Without `mixing.terminals_run`'),
        '404': error('No such terminal'),
      },
    },
  },
  '/api/mixing/terminals/open-path': {
    post: {
      tags,
      summary: 'Open a path a terminal printed',
      description:
        "On this computer, and asked only from it: a folder or a viewable file (text, JSON, PDF, images, audio) opens in its app; anything else is shown in its folder. Only an administrator (a super admin or this computer's own window) holding `mixing.terminals_run`; never the agent token.",
      security,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['path'],
              properties: { path: { type: 'string' } },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'What it did',
          content: data({
            type: 'object',
            properties: {
              result: { type: 'string', enum: ['opened', 'revealed'] },
            },
          }),
        },
        '403': error(
          'Asked from another device, or not an administrator holding `mixing.terminals_run`',
        ),
        '404': error('No such path'),
      },
    },
  },
}
