/** Raw output kept per terminal for viewers who attach later (AI Mixing's SCROLLBACK_BYTES). */
export const SCROLLBACK_BYTES = 4 * 1024 * 1024

/** A viewer this far behind is resynced instead of buffered further (VIEWER_MAX_PENDING). */
export const VIEWER_MAX_PENDING = 2 * 1024 * 1024

/** After SIGHUP, a terminal's process group gets this long before SIGKILL. */
export const KILL_GRACE_MS = 2000

/** The same when Church Hub quits: short, but bash still hangs up its background jobs. */
export const SHUTDOWN_GRACE_MS = 300

/** How long closing a terminal waits for its program to be gone. */
export const KILL_WAIT_MS = 3000

/** A session folder untouched this long is removed at start-up. */
export const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

/** At most this many files, and bytes in all, in one session folder. */
export const SESSION_MAX_FILES = 200
export const SESSION_MAX_BYTES = 5 * 1024 * 1024

/** At most this many terminals at once: each is a process on the church's computer. */
export const MAX_TERMINALS = 12

/** A PTY is at least this big, and at most this. */
export const MIN_SIZE = 2
export const MAX_SIZE = 500

/** The MCP server's name in an agent's config: its tools are `mcp__church-hub__*`. */
export const MCP_SERVER_NAME = 'church-hub'

/** An MCP tool may take this long (a recording, an analysis). */
export const TOOL_TIMEOUT_SEC = 900

/** The agent token reaches agents only through their environment, never a file. */
export const TOKEN_ENV = 'CHURCH_HUB_AGENT_TOKEN'

/** The session's terminal id in its agent's environment. */
export const SESSION_ENV = 'CHURCH_HUB_TERMINAL_ID'

/**
 * The header a session's agent sends it in (from SESSION_ENV), so a step it
 * reports and a question it asks reach its own chat.
 */
export const SESSION_HEADER = 'X-Church-Hub-Session'

/** The Claude Code MCP config's file in a session folder (`--mcp-config`). */
export const CLAUDE_MCP_FILE = 'church-hub.mcp.json'

/** Files dropped on a terminal go in this folder of its session's. */
export const DROPPED_FILES_DIR = 'files'

/** A dropped file is at most this big: under the remote tunnel's 64 MB body. */
export const DROPPED_FILE_MAX_BYTES = 50 * 1024 * 1024

/** A session's `files/` folder holds at most this many dropped files. */
export const DROPPED_FILES_MAX = 200

/** A headless agent's line longer than this is dropped (as the audio daemon's are). */
export const CONVERSATION_LINE_MAX_BYTES = 1024 * 1024

/** The end of what a headless agent wrote on stderr, shown when it ends badly. */
export const STDERR_TAIL_BYTES = 2000

/** A tool's result in the conversation is cut to this many characters. */
export const TOOL_OUTPUT_MAX = 4000

/** A picture given to Claude is sent as a picture up to this size (the Messages API's 5 MB). */
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024
