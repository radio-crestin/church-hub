import { Maximize2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useMediaQuery } from '~/hooks/useMediaQuery'
import { TerminalExitBar } from './TerminalExitBar'
import { TerminalKeyBar } from './TerminalKeyBar'
import { TerminalSearch } from './TerminalSearch'
import { useFontSize } from '../hooks/useFontSize'
import { usePageVisible } from '../hooks/usePageVisible'
import { useTerminalViewer } from '../hooks/useTerminalViewer'
import { useThemeVersion } from '../hooks/useThemeVersion'
import { useXterm } from '../hooks/useXterm'
import type { TerminalInfo } from '../types'
import { terminalKeys } from '../utils/terminalKeys'
import { terminalTheme } from '../utils/terminalTheme'

interface TerminalPaneProps {
  terminal: TerminalInfo
  canRun: boolean
  onRestart: () => void
  onClose: () => void
}

/**
 * One terminal on screen (AI Mixing's TerminalPane): xterm.js attached to the
 * server's PTY while the page is visible, with search, the key bar on a
 * phone, and Restart or Close once it ended. A screen that doesn't set the
 * PTY's size shows it at the size another screen set, with "Fit to this
 * screen".
 */
export function TerminalPane({
  terminal,
  canRun,
  onRestart,
  onClose,
}: TerminalPaneProps) {
  const { t } = useTranslation('mixing')
  const container = useRef<HTMLDivElement>(null)
  const touch = useMediaQuery('(pointer: coarse)')
  const narrow = useMediaQuery('(max-width: 767px)')
  const visible = usePageVisible()
  const themeVersion = useThemeVersion()
  const font = useFontSize()
  const xterm = useXterm(container, { fontSize: font.size, touch })
  const viewer = useTerminalViewer(terminal.id, xterm, visible)
  const [searching, setSearching] = useState(false)
  const { state } = viewer

  useEffect(() => {
    if (xterm) xterm.term.options.theme = terminalTheme()
  }, [xterm, themeVersion])

  useEffect(() => {
    const element = container.current
    if (!element || !xterm) return
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(viewer.refit)
    })
    observer.observe(element)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [xterm, font.size, state.yours])

  useEffect(() => {
    if (!xterm) return
    xterm.term.attachCustomKeyEventHandler(
      terminalKeys(xterm.term, {
        send: viewer.send,
        openSearch: () => setSearching(true),
        zoom: font.zoom,
      }),
    )
  }, [xterm, viewer.send, font.zoom])

  const paste = async () => {
    const text = await navigator.clipboard?.readText().catch(() => '')
    if (text) xterm?.term.paste(text)
    xterm?.term.focus()
  }

  return (
    <div
      data-testid="mixing-terminal"
      data-terminal-id={terminal.id}
      data-connected={state.connected}
      data-can-input={state.canInput}
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-panel"
    >
      <div className="relative min-h-0 flex-1">
        <div
          ref={container}
          data-testid="mixing-terminal-screen"
          onPointerDown={viewer.activate}
          onFocus={viewer.activate}
          className="absolute inset-0 overflow-auto py-2 pl-3"
        />
        {searching && xterm && (
          <TerminalSearch
            search={xterm.search}
            onClose={() => {
              setSearching(false)
              xterm.term.focus()
            }}
          />
        )}
        {state.canInput && !state.yours && state.connected && (
          <button
            type="button"
            onClick={() => {
              viewer.activate()
              xterm?.term.focus()
            }}
            data-testid="mixing-terminal-fit"
            className="absolute right-3 bottom-3 flex h-8 items-center gap-1.5 rounded-lg bg-field px-3 text-sm text-fg-label shadow-popover hover:text-fg focus:outline-none focus-visible:ring-1 focus-visible:ring-focus max-md:h-11"
          >
            <Maximize2 size={14} strokeWidth={1.75} aria-hidden />
            {t('terminals.fit')}
          </button>
        )}
      </div>
      {state.gone === 'refused' && (
        <p className="border-t border-line px-3 py-2 text-sm text-fg-hint">
          {t('terminals.refused')}
        </p>
      )}
      {!state.running && (
        <TerminalExitBar
          terminal={terminal}
          exitCode={state.exitCode}
          canRun={canRun}
          onRestart={onRestart}
          onClose={onClose}
        />
      )}
      {(touch || narrow) && state.canInput && state.running && (
        <TerminalKeyBar
          ctrl={viewer.ctrl}
          onCtrl={viewer.armCtrl}
          onSend={viewer.send}
          appCursor={() => xterm?.term.modes.applicationCursorKeysMode ?? false}
          onPaste={() => void paste()}
          onZoom={font.zoom}
        />
      )}
    </div>
  )
}
