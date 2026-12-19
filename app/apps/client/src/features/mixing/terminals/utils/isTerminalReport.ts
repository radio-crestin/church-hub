// What xterm.js sends back on its own, answering a program's queries: device
// attributes, the cursor position, mode and setting reports, colour reports.
// With several viewers, only one may answer each, once: the one the PTY's
// size follows, for output that is live (AI Mixing's terminal-reports.ts).

const REPORTS = [
  /^\x1b\[\?[\d;]*c$/, // primary device attributes
  /^\x1b\[>[\d;]*c$/, // secondary device attributes
  /^\x1b\[\d*n$/, // device status
  /^\x1b\[\d+;\d+R$/, // cursor position
  /^\x1b\[\??[\d;]*\$y$/, // mode report (DECRPM)
  /^\x1b\[\?\d*u$/, // keyboard protocol flags
  /^\x1bP[\s\S]*\x1b\\$/, // DCS reports: settings (DECRQSS), version (XTVERSION)
  /^\x1b\]\d+;[\s\S]*(?:\x07|\x1b\\)$/, // OSC reports: colours
]

/** Modified F3 is `CSI 1 ; mod R`, the same as a cursor report at the top left: a key. */
const MODIFIED_F3 = /^\x1b\[1;[2-8]R$/

/** Whether `data` from xterm.js is its answer to a query, not something typed. */
export function isTerminalReport(data: string): boolean {
  return !MODIFIED_F3.test(data) && REPORTS.some((report) => report.test(data))
}
