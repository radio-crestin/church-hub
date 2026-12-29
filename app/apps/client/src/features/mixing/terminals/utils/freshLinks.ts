import type { Terminal } from '@xterm/xterm'

/**
 * Finds the links in what a terminal printed under a pointer at rest. xterm
 * (5.5) looks for links only where the pointer moved to, and keeps what it
 * found on that line: an address printed there after stayed plain text, for a
 * click too, until the pointer left the line. So the first move or press after
 * new output looks again: the pointer goes to another line and back, for
 * xterm's own link finder alone (these events don't bubble).
 */
export function freshLinks(term: Terminal): void {
  const screen = term.element?.querySelector<HTMLElement>('.xterm-screen')
  if (!screen) return
  let printed = false
  term.onWriteParsed(() => {
    printed = true
  })
  const lookAgain = (event: MouseEvent) => {
    if (!printed || !event.isTrusted) return
    printed = false
    const { top, height } = screen.getBoundingClientRect()
    const row = height / term.rows
    const { clientX, clientY } = event
    const elsewhere = clientY - top < row ? clientY + row : clientY - row
    for (const y of [elsewhere, clientY]) {
      screen.dispatchEvent(new MouseEvent('mousemove', { clientX, clientY: y }))
    }
  }
  // Before xterm's own listeners, which are on the screen itself.
  term.element?.addEventListener('mousemove', lookAgain, true)
  term.element?.addEventListener('mousedown', lookAgain, true)
}
