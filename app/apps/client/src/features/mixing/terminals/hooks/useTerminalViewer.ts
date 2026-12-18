import { useCallback, useEffect, useRef, useState } from 'react'

import type { Xterm } from './useXterm'
import { DEFAULT_COLS, DEFAULT_ROWS } from '../constants'
import { TerminalViewer } from '../service/TerminalViewer'
import { isTerminalReport } from '../utils/isTerminalReport'
import { withCtrl } from '../utils/withCtrl'

export interface ViewerState {
  connected: boolean
  /** This person may type (else they watch read-only). */
  canInput: boolean
  /** The PTY's size follows this screen. */
  yours: boolean
  running: boolean
  exitCode: number | null
  gone: 'closed' | 'refused' | null
}

const INITIAL: ViewerState = {
  connected: false,
  canInput: false,
  yours: false,
  running: true,
  exitCode: null,
  gone: null,
}

/**
 * Connects an xterm to a terminal on the server: output in, keys out (only
 * when this person may type), the size shared with the other viewers. It
 * detaches while `visible` is false, so nothing streams to a hidden page,
 * and reattaches with only what it missed.
 */
export function useTerminalViewer(
  id: string,
  xterm: Xterm | null,
  visible: boolean,
) {
  const [state, setState] = useState<ViewerState>(INITIAL)
  const viewerRef = useRef<TerminalViewer | null>(null)
  const stateRef = useRef(state)
  stateRef.current = state
  const liveRef = useRef(false)
  const ctrlRef = useRef(false)
  const [ctrl, setCtrl] = useState(false)
  const armCtrl = (armed: boolean) => {
    ctrlRef.current = armed
    setCtrl(armed)
  }

  useEffect(() => {
    if (!xterm) return
    const { term } = xterm
    const patch = (next: Partial<ViewerState>) =>
      setState((previous) => ({ ...previous, ...next }))
    const proposed = () => xterm.fit.proposeDimensions()
    const viewer = new TerminalViewer(
      id,
      {
        cols: proposed()?.cols ?? DEFAULT_COLS,
        rows: proposed()?.rows ?? DEFAULT_ROWS,
      },
      {
        onHello: (hello) => {
          if (hello.reset) term.reset()
          term.options.disableStdin = !hello.canInput
          if (hello.windowsPty) term.options.windowsPty = hello.windowsPty
          if (hello.yours) xterm.fit.fit()
          else term.resize(hello.cols, hello.rows)
          patch({
            canInput: hello.canInput,
            yours: hello.yours,
            running: hello.running,
            exitCode: hello.exitCode,
            gone: null,
          })
        },
        onOutput: (bytes, live) => {
          liveRef.current = live
          term.write(bytes)
        },
        onSize: ({ cols, rows, yours }) => {
          if (!yours) term.resize(cols, rows)
          else xterm.fit.fit()
          patch({ yours })
        },
        onExit: (exitCode) => patch({ running: false, exitCode }),
        onGone: (gone) => patch({ gone, connected: false }),
        onConnected: (connected) => patch({ connected }),
      },
    )
    viewerRef.current = viewer
    const typed = term.onData((data) => {
      const now = stateRef.current
      if (!now.canInput) return
      // xterm's own answer to a query: only the size owner's, to live output.
      if (isTerminalReport(data) && !(now.yours && liveRef.current)) return
      if (ctrlRef.current && data.length === 1) {
        armCtrl(false)
        viewer.write(withCtrl(data))
        return
      }
      viewer.write(data)
    })
    const resized = term.onResize(({ cols, rows }) => {
      if (stateRef.current.yours) viewer.resize(cols, rows)
    })
    return () => {
      typed.dispose()
      resized.dispose()
      viewer.close()
      viewerRef.current = null
    }
  }, [id, xterm])

  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    if (visible) viewer.resume()
    else viewer.suspend()
  }, [visible])

  const send = useCallback((data: string) => {
    if (stateRef.current.canInput) viewerRef.current?.write(data)
  }, [])

  /** This screen is in use: the PTY takes its size. */
  const activate = useCallback(() => {
    if (!stateRef.current.canInput || !xterm) return
    const size = xterm.fit.proposeDimensions()
    if (size) viewerRef.current?.resize(size.cols, size.rows)
    viewerRef.current?.activate()
  }, [xterm])

  /** The screen's own size changed: fit when the PTY follows it. */
  const refit = useCallback(() => {
    if (!xterm) return
    const size = xterm.fit.proposeDimensions()
    if (!size) return
    if (stateRef.current.yours || !stateRef.current.connected) {
      xterm.fit.fit()
    }
    viewerRef.current?.resize(size.cols, size.rows)
  }, [xterm])

  return { state, ctrl, armCtrl, send, activate, refit }
}
