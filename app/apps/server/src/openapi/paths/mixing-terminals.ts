import { errorBody, json, security } from './mixing-schemas'
import { THINKING_LEVELS } from '../../service/mixing/agents/thinking/thinkingLevels'

const tags = ['Mixing terminals']

const data = (schema: object) =>
  json({ type: 'object', properties: { data: schema } })

const terminal = {
  type: 'object',
  properties: {
    id: { type: 'string', example: 'tm1abcd' },
    agent: { type: 'string', enum: ['claude-code', 'codex', 'shell'] },
    label: { type: 'string', example: 'Claude' },
    sessionDir: {
      type: 'string',
      description:
        "The session's own folder, in Church Hub's data: the MCP config and the know-how commands. It runs there.",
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
    mode: {
      type: 'string',
      enum: ['conversation', 'terminal'],
      description:
        'An agent shown as a conversation (run headless: Claude Code over stream-json, Codex through its app server) or in its own terminal; a shell is always a terminal.',
    },
    busy: {
      type: 'boolean',
      description: "A conversation's agent is working on a turn.",
    },
    review: {
      type: 'boolean',
      description:
        'Proposals-only (the person approves each change): its agent proposes (proposal_save) and is refused every tool that could write to a mixer.',
    },
    thinking: {
      type: ['string', 'null'],
      enum: [...THINKING_LEVELS['claude-code'], null],
      description:
        'How long its agent thinks before it answers; null for a shell.',
    },
    resumes: {
      type: 'boolean',
      description:
        "Started again, its agent goes on with the same conversation (a Codex opened in its terminal can't).",
    },
    waiting: {
      type: ['object', 'null'],
      description:
        "What a conversation's agent waits on the person for, the newest first: a `question` (Claude Code's AskUserQuestion, or one asked with the ask_user tool, with `context`: the playbook, step and mixer it is about) or an `ask` (a permission prompt, `text` the tool). The app shows a notice until it is answered; null when nothing waits.",
      properties: {
        requestId: { type: 'string' },
        kind: { type: 'string', enum: ['question', 'ask'] },
        text: { type: 'string' },
        context: {
          type: ['object', 'null'],
          properties: {
            playbookTitle: { type: 'string' },
            step: { type: 'integer' },
            stepTitle: { type: 'string' },
            mixer: { type: 'string', enum: ['console', 'virtual'] },
          },
        },
        question: {
          type: 'object',
          description:
            "The whole question (a `question` only): `question`, `header`, `options` ({label, description}), `multiSelect` and its `ui`, a component the app draws (the ask_user tool's `ui`; an agent-made one by its `hash`, its frame from the app_ui_html tool).",
        },
      },
    },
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
        'Every terminal, oldest first; whether this caller may start, type in and close them (`canRun`: an administrator (a super admin or the system token) holding `mixing.terminals_run`, from this computer or with other devices allowed (`PUT /api/mixing/terminals/settings`); never the agent token); whether other devices are allowed (`otherDevices`, on until turned off), and whether this caller may change that (`canChangeSettings`: an administrator at this computer). Needs `mixing.terminals_watch` or `mixing.terminals_run`, from this computer or with other devices allowed (else 403). Another device needs a sign-in that never crossed the network unencrypted (docs/direct-link.md): with any other it gets 403 `new_code_needed`.',
      security,
      responses: {
        '200': {
          description: 'The terminals',
          content: data({
            type: 'object',
            properties: {
              terminals: { type: 'array', items: terminal },
              canRun: { type: 'boolean' },
              otherDevices: { type: 'boolean' },
              canChangeSettings: { type: 'boolean' },
            },
          }),
        },
        '403': error('From another device while other devices are off'),
      },
    },
    post: {
      tags,
      summary: 'Start a terminal',
      description:
        "Creates a session folder (Claude Code's `church-hub.mcp.json` and know-how plugin, Codex's `AGENTS.md` and skills), then runs the agent or this computer's shell in a PTY there. Church Hub chooses the folder: a request naming one (`folder`) is refused. Every terminal gets the agent token in `CHURCH_HUB_AGENT_TOKEN`, never in a file. Claude Code and Codex start in the permission mode Settings › Mixing › AI agents sets (`GET/PUT /api/mixing/agents/permissions`), the same as when Church Hub connects them; restarting one takes the mode as it is then. They think as long as `GET/PUT /api/mixing/agents/thinking` says (high until changed). A terminal runs a shell on this computer, so only an administrator (a super admin or the system token) holding `mixing.terminals_run`, from this computer or with other devices allowed (`PUT /api/mixing/terminals/settings`); never the agent token may start one.",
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
                mode: {
                  type: 'string',
                  enum: ['conversation', 'terminal'],
                  default: 'conversation',
                  description:
                    'How an agent is shown first; a shell is always a terminal. Claude Code gets its session id now, so both ways show one session.',
                },
                cols: { type: 'integer', default: 100 },
                rows: { type: 'integer', default: 30 },
                prompt: {
                  type: 'string',
                  maxLength: 2000,
                  description:
                    'The conversation\'s first message, said as the agent starts (Mixing\'s Start on a playbook: "Run the Church Hub playbook …"). Only for an agent shown as a conversation.',
                },
                mixReview: {
                  type: 'boolean',
                  default: false,
                  description:
                    'A Mix review: it starts as a conversation running the mix-review playbook, with `prompt` as what to review (none: the agent asks). The agent listens to the channels and makes the changes itself, each one undoable in Changes; with `review`, it proposes them instead. Not for a shell.',
                },
                review: {
                  type: 'boolean',
                  default: false,
                  description:
                    "Proposals-only: the person approves each change, so the agent proposes (proposal_save) and can't write to any mixer. The session connects with its own token, so Church Hub knows which session calls; every tool that could change a mixer is refused (403) and left out of its tool list. Claude Code and Codex get only Church Hub's MCP server. Only for an agent shown as a conversation.",
                },
                onlyIfNone: {
                  type: 'boolean',
                  default: false,
                  description:
                    'Starts one only when no terminal is open; else answers with the newest one. Two screens that open Mixing › Agents at the same moment share one this way.',
                },
              },
            },
          },
        },
      },
      responses: {
        '201': { description: 'It started', content: data(terminal) },
        '400': error(
          "The agent isn't installed, or the request names a folder",
        ),
        '403': error('Not an administrator holding `mixing.terminals_run`'),
        '409': error('Too many terminals run at once'),
      },
    },
  },
  '/api/mixing/terminals/settings': {
    put: {
      tags,
      summary: 'Allow terminals from other devices',
      description:
        'Whether phones and other computers (the LAN, the remote-access tunnel) may watch the terminals, and an administrator start and type in them from there. Off until someone allows it; only an administrator at this computer may change it (never through the settings API), and turning it off lets every viewer elsewhere go at once.',
      security,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['otherDevices'],
              properties: { otherDevices: { type: 'boolean' } },
            },
          },
        },
      },
      responses: {
        '200': {
          description: 'The settings',
          content: data({
            type: 'object',
            properties: { otherDevices: { type: 'boolean' } },
          }),
        },
        '400': error('otherDevices is not true or false'),
        '403': error('Not an administrator at this computer'),
      },
    },
  },
  '/api/mixing/terminals/agents': {
    get: {
      tags,
      summary: 'Which agents this computer can run',
      description:
        "Claude Code (`claude`) and Codex (`codex`) when found on this computer's PATH, and its shell. Only an administrator (a super admin or the system token) holding `mixing.terminals_run`, from this computer or with other devices allowed (`PUT /api/mixing/terminals/settings`); never the agent token.",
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
        'A one-time ticket (60 s) for `GET /ws/terminal?ticket=&cols=&rows=&from=`, a WebSocket: binary frames carry the output (and input); text frames carry JSON. The server sends `hello` (`offset`, `reset`, `live`, `cols`, `rows`, `yours`, `canInput`, `running`, `exitCode`, `windowsPty`), the scrollback since `from` (or all it holds after a reset), then live output, `size`, `exit`, `closed` and `replaced`. The viewer sends `{t:"input",data}`, `{t:"resize",cols,rows}` and `{t:"activate"}`; the PTY takes the size of the viewer used last. Output streams only to attached viewers, and nothing typed or printed is logged. When `canRun` the viewer may type; anyone else with a terminal permission watches read-only. A session shown as a conversation sends `{t:"conversation",items,busy,canInput,running}` instead of `hello` and output, then `{t:"item",item}` (an item added, or replaced whole by its `id`: `user`, `text`, `thinking`, `tool` with its result, `ask` (a permission prompt), `question` (one asked with ask_user carries `context`: the playbook, step and mixer), `playbook` (a playbook step the agent finished or skipped, or the end of the playbook, with its mixer and note), `end` of a turn, `notice`; an `end` or `notice` Church Hub wrote itself carries `errorKey` or `key`, shown in the language of the viewer), `{t:"delta",id,text}` (more words of a `text` item, appended), `{t:"busy",busy}`, `exit`, `closed` and `replaced`; its viewer sends `{t:"say",text,files}` (`files`: paths from `POST /api/mixing/terminals/{id}/files`; any other path is dropped), `{t:"answer",requestId,allow,always}` or `{t:"answer",requestId,answers}` (a question: its text → the chosen labels) and `{t:"stop"}`. What is said is never logged. From another device only with other devices allowed; turning them off lets every such viewer go. A socket without a valid ticket, for another terminal, or from another device while they are off is refused (403).',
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
        '403': error('From another device while other devices are off'),
        '404': error('No such terminal'),
      },
    },
  },
  '/api/mixing/terminals/{id}/restart': {
    post: {
      tags,
      summary: 'Run a terminal again',
      description:
        'Ends its program and runs it again in its place, with the same folder and label; its viewers get `replaced` and attach again. A second restart or switch of the same session waits for the one running; one closed meanwhile is not started (409). Only an administrator (a super admin or the system token) holding `mixing.terminals_run`, from this computer or with other devices allowed (`PUT /api/mixing/terminals/settings`); never the agent token.',
      security,
      parameters: [idParam],
      responses: {
        '200': { description: 'It runs again', content: data(terminal) },
        '400': error("The agent isn't installed any more"),
        '403': error('Not an administrator holding `mixing.terminals_run`'),
        '404': error('No such terminal'),
      },
    },
  },
  '/api/mixing/terminals/{id}/mode': {
    post: {
      tags,
      summary: "Show an agent's session as a conversation or its terminal",
      description:
        "Continues the same session the other way: its conversation in its own terminal (`claude --resume`, `codex resume`), or its terminal session as a conversation (Claude Code's from its transcript, so turns taken in the terminal show too). The program ends and the other starts in its place, same id; its viewers get `replaced` and attach again. A turn still running is refused (409): stop it first. A second switch or restart of the same session waits for the one running, then finds it as that one left it. A shell is always a terminal (400). Only an administrator (a super admin or the system token) holding `mixing.terminals_run`, from this computer or with other devices allowed; never the agent token.",
      security,
      parameters: [idParam],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['mode'],
          properties: {
            mode: { type: 'string', enum: ['conversation', 'terminal'] },
          },
        }),
      },
      responses: {
        '200': { description: 'Shown that way', content: data(terminal) },
        '400': error('A shell, or not a mode'),
        '403': error('Not an administrator holding `mixing.terminals_run`'),
        '404': error('No such terminal'),
        '409': error('The agent is working on a turn'),
      },
    },
  },
  '/api/mixing/terminals/{id}/thinking': {
    post: {
      tags,
      summary: 'Change how much an agent thinks',
      description:
        "Sets one session's thinking level from now on. A conversation takes it as it runs (Claude Code from its next step, Codex from its next turn). An agent's own terminal takes it only as it starts, so it starts again in its place, same id: `resumes` says whether it goes on with the same conversation, and a turn it was working on stops. A session that ended keeps it for its restart. Only an administrator (a super admin or the system token) holding `mixing.terminals_run`, from this computer or with other devices allowed; never the agent token.",
      security,
      parameters: [idParam],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['level'],
          properties: {
            level: {
              type: 'string',
              enum: THINKING_LEVELS['claude-code'],
              description: '`max` is only for Claude Code.',
            },
          },
        }),
      },
      responses: {
        '200': { description: 'It thinks that long', content: data(terminal) },
        '400': error('A shell, or not a level this agent takes'),
        '403': error('Not an administrator holding `mixing.terminals_run`'),
        '404': error('No such terminal'),
      },
    },
  },
  '/api/mixing/terminals/{id}/answer': {
    post: {
      tags,
      summary: "Answer an agent's question outside its chat",
      description:
        "Answers the question a conversation's agent asked with ask_user (its `waiting.requestId`) from elsewhere in the app, such as the Guide me panel: the card is marked answered and the answer said to the agent as the person's next message, as if answered in the chat. 409 when it no longer waits. Only an administrator (a super admin or the system token) holding `mixing.terminals_run`, from this computer or with other devices allowed; never the agent token.",
      security,
      parameters: [idParam],
      requestBody: {
        required: true,
        content: json({
          type: 'object',
          required: ['requestId', 'answers'],
          properties: {
            requestId: { type: 'string', example: 'ask-user-m4x1abcd' },
            answers: {
              type: 'object',
              additionalProperties: { type: 'string' },
              description:
                "The question's text → the answer, the chosen labels comma separated.",
            },
          },
        }),
      },
      responses: {
        '200': {
          description: 'Answered',
          content: data({
            type: 'object',
            properties: { answered: { type: 'boolean', const: true } },
          }),
        },
        '400': error('Not a request id and answers'),
        '403': error('Not an administrator holding `mixing.terminals_run`'),
        '404': error('No such terminal, or not a conversation'),
        '409': error('The question no longer waits'),
      },
    },
  },
  '/api/mixing/terminals/{id}/files': {
    post: {
      tags,
      summary: 'Drop a file on a terminal',
      description:
        "Saves the body, a file dropped or pasted on the terminal, in its session's folder (`<session>/files/`), never over another (`name (2).ext`), and returns its full path, which the client types into the terminal quoted. At most 50 MB (by Content-Length before anything is read, else while reading), and at most 200 files per session. Only an administrator (a super admin or the system token) holding `mixing.terminals_run`, from this computer or with other devices allowed (`PUT /api/mixing/terminals/settings`); never the agent token.",
      security,
      parameters: [
        idParam,
        {
          name: 'name',
          in: 'query',
          required: true,
          description:
            "The file's name; path parts and characters no system allows are dropped.",
          schema: { type: 'string' },
        },
      ],
      requestBody: {
        required: true,
        content: {
          'application/octet-stream': {
            schema: { type: 'string', format: 'binary' },
          },
        },
      },
      responses: {
        '201': {
          description: 'Saved',
          content: data({
            type: 'object',
            required: ['path'],
            properties: { path: { type: 'string' } },
          }),
        },
        '400': error('No name'),
        '403': error('Not an administrator holding `mixing.terminals_run`'),
        '404': error('No such terminal'),
        '413': error(
          'Bigger than 50 MB, or the session already holds 200 files',
        ),
      },
    },
  },
  '/api/mixing/terminals/{id}': {
    delete: {
      tags,
      summary: 'Close a terminal',
      description:
        'Ends its program and what it started (SIGHUP to its process group, SIGKILL about 2 s later; on Windows the ConPTY closes and `taskkill /T /F` ends the tree) and takes it off the list; its viewers get `closed`. Only an administrator (a super admin or the system token) holding `mixing.terminals_run`, from this computer or with other devices allowed (`PUT /api/mixing/terminals/settings`); never the agent token.',
      security,
      parameters: [idParam],
      responses: {
        '204': { description: 'Closed' },
        '403': error('Not an administrator holding `mixing.terminals_run`'),
        '404': error('No such terminal'),
      },
    },
  },
  '/api/mixing/terminals/open-path': {
    post: {
      tags,
      summary: 'Open a path a terminal printed',
      description:
        'On this computer, and asked only from it: a folder or a viewable file (text, JSON, PDF, images, audio) opens in its app; anything else is shown in its folder. Only an administrator (a super admin or the system token) holding `mixing.terminals_run`, from this computer or with other devices allowed (`PUT /api/mixing/terminals/settings`); never the agent token.',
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
