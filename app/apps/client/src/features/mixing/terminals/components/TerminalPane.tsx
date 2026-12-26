import { Maximize2 } from 'lucide-react'
import { useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useMediaQuery } from '~/hooks/useMediaQuery'
import { TerminalExitBar } from './TerminalExitBar'
import { TerminalKeyBar } from './TerminalKeyBar'
import { TerminalSearch } from './TerminalSearch'
import { useInfo } from '../../hooks/useInfoLine'
import { useDroppedFiles } from '../hooks/useDroppedFiles'
import { useFontSize } from '../hooks/useFontSize'
import { usePageVisible } from '../hooks/usePageVisible'
import { useTerminalViewer } from '../hooks/useTerminalViewer'
import { useThemeVersion } from '../hooks/useThemeVersion'
import { useXterm } from '../hooks/useXterm'
import type { TerminalInfo } from '../types'
import { isMac } from '../utils/isMac'
import { quotePath } from '../utils/quotePath'
import { terminalKeys } from '../utils/terminalKeys'
import { terminalTheme } from '../utils/terminalTheme'

interface TerminalPaneProps {
  terminal: TerminalInfo
  canRun: boolean
  onRestart: () => void
  onClose: () => void
  /** Find is open (from the control bar or the keyboard). */
  searching: boolean
  onSearching: (open: boolean) => void
  /** Started or opened from this screen: it takes the size and the keyboard. */
  takeOver: boolean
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
  searching,
  onSearching,
  takeOver,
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
  const { state } = viewer
  const mod = isMac() ? '⌘' : 'Ctrl'
  const windows = Boolean(xterm?.term.options.windowsPty?.backend)
  // A dropped file's path is typed in, quoted for the shell, as a native terminal does.
  const typePaths = useCallback(
    (paths: string[]) =>
      viewer.send(
        `${paths.map((path) => quotePath(path, windows)).join(' ')} `,
      ),
    [viewer.send, windows],
  )
  const dropped = useDroppedFiles(
    terminal.id,
    state.canInput && state.running,
    typePaths,
  )
  const screenInfo = useInfo(
    t('terminals.info.screen', {
      find: isMac() ? '⌘F' : 'Ctrl+Shift+F',
      zoom: `${mod} + / −`,
    }),
  )

  // Once attached, a session opened here is this screen's to size and type in.
  useEffect(() => {
    if (!takeOver || !xterm || !state.connected || !state.canInput) return
    viewer.activate()
    xterm.term.focus()
  }, [takeOver, xterm, state.connected, state.canInput, viewer.activate])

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
        openSearch: () => onSearching(true),
        zoom: font.zoom,
      }),
    )
  }, [xterm, viewer.send, font.zoom, onSearching])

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
      className="flex min-h-0 flex-1 flex-col bg-panel"
    >
      <div
        className="relative min-h-0 flex-1"
        {...dropped.handlers}
        // A pasted screenshot or file goes the way a dropped one does.
        onPasteCapture={(event) => {
          const files = Array.from(event.clipboardData.files)
          if (files.length === 0 || !state.canInput) return
          event.preventDefault()
          event.stopPropagation()
          dropped.give(files)
        }}
      >
        <div
          ref={container}
          data-testid="mixing-terminal-screen"
          {...screenInfo}
          onPointerDown={viewer.activate}
          onFocus={() => {
            viewer.activate()
            screenInfo.onFocus()
          }}
          className="absolute inset-0 overflow-auto py-2 pl-3"
        />
        {searching && xterm && (
          <TerminalSearch
            search={xterm.search}
            onClose={() => {
              onSearching(false)
              xterm.term.focus()
            }}
          />
        )}
        {dropped.dragging && (
          <div
            data-testid="mixing-terminal-drop"
            className="pointer-events-none absolute inset-2 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-panel/90 text-sm font-medium text-fg"
          >
            {t('terminals.drop.hint')}
          </div>
        )}
        {dropped.uploading > 0 && (
          <p
            role="status"
            data-testid="mixing-terminal-uploading"
            className="absolute bottom-3 left-3 rounded-lg bg-field px-3 py-1.5 text-sm text-fg-label shadow-popover"
          >
            {t('terminals.drop.uploading', { count: dropped.uploading })}
          </p>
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
      {dropped.failed && (
        <p
          role="alert"
          data-testid="mixing-terminal-drop-failed"
          className="border-t border-line px-3 py-2 text-sm text-fg-hint"
        >
          {t('terminals.drop.failed', { name: dropped.failed })}
        </p>
      )}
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
          onAttach={dropped.give}
          onZoom={font.zoom}
        />
      )}
    </div>
  )
}
