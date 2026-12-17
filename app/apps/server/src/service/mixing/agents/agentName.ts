/** Known MCP clients, by what their client name or User-Agent says (AI Mixing's KNOWN_AGENTS). */
const KNOWN_AGENTS: [RegExp, string][] = [
  [/claude[-_ ]?code|claude-cli/i, 'Claude Code'],
  [/claude[-_ ]?(ai|desktop)/i, 'Claude Desktop'],
  [/codex/i, 'Codex'],
  [/cursor/i, 'Cursor'],
  [/gemini/i, 'Gemini CLI'],
  [/vscode|visual studio code|copilot/i, 'VS Code'],
  [/church[-_ ]hub[-_ ]python/i, 'Python'],
  [/claude/i, 'Claude'],
]

/** The longest name kept: a header is free text. */
const MAX_NAME = 40

/**
 * The agent's display name for the change log: the `X-Church-Hub-Agent`
 * header (the stdio bridge sets it from the client's own name), else the
 * User-Agent, matched against the known clients; "AI agent" when unknown.
 */
export function agentName(req: Request): string {
  const given = req.headers.get('X-Church-Hub-Agent')?.trim()
  const said = given || req.headers.get('User-Agent') || ''
  const known = KNOWN_AGENTS.find(([pattern]) => pattern.test(said))
  if (known) return known[1]
  return given ? given.slice(0, MAX_NAME) : 'AI agent'
}
