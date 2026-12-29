import { FitAddon } from '@xterm/addon-fit'
import { SearchAddon } from '@xterm/addon-search'
import { Unicode11Addon } from '@xterm/addon-unicode11'
import { WebLinksAddon } from '@xterm/addon-web-links'
import { Terminal } from '@xterm/xterm'
import { type RefObject, useEffect, useState } from 'react'
import '@xterm/xterm/css/xterm.css'

import { isLocalhost } from '~/config'
import { openExternalUrl } from '~/features/livestream/utils/openInBrowser'
import { mixingRequest } from '../../service/mixingRequest'
import { TERMINAL_FONT } from '../constants'
import { withBrowserAddresses } from '../utils/agentAddress'
import { freshLinks } from '../utils/freshLinks'
import { loadRenderer, type TerminalRenderer } from '../utils/loadRenderer'
import { oscClipboard } from '../utils/oscClipboard'
import { pathLinks } from '../utils/pathLinks'
import { terminalTheme } from '../utils/terminalTheme'

export interface Xterm {
  term: Terminal
  fit: FitAddon
  search: SearchAddon
  renderer: TerminalRenderer
}

interface XtermOptions {
  fontSize: number
  /** A finger, not a mouse: xterm's DOM renderer. */
  touch: boolean
}

/**
 * An xterm.js terminal in `container`, with AI Mixing's addons: fit, search,
 * web links (opened in the browser), unicode 11, copying to the clipboard
 * (OSC 52, write only: oscClipboard), and
 * WebGL with a canvas fallback. On this computer, paths it prints are links
 * too. Gone with the component.
 */
export function useXterm(
  container: RefObject<HTMLDivElement | null>,
  { fontSize, touch }: XtermOptions,
): Xterm | null {
  const [xterm, setXterm] = useState<Xterm | null>(null)

  useEffect(() => {
    const element = container.current
    if (!element) return
    const term = new Terminal({
      fontFamily: TERMINAL_FONT,
      fontSize,
      lineHeight: 1.15,
      cursorBlink: true,
      cursorStyle: 'bar',
      scrollback: 10_000,
      macOptionIsMeta: true,
      macOptionClickForcesSelection: true,
      allowProposedApi: true,
      theme: terminalTheme(),
    })
    const fit = new FitAddon()
    const search = new SearchAddon()
    term.loadAddon(fit)
    term.loadAddon(new Unicode11Addon())
    term.unicode.activeVersion = '11'
    term.loadAddon(search)
    oscClipboard(term)
    term.loadAddon(
      new WebLinksAddon(
        (_event, uri) => void openExternalUrl(withBrowserAddresses(uri)),
      ),
    )
    if (isLocalhost()) {
      term.registerLinkProvider(
        pathLinks(term, (path) => {
          void mixingRequest('terminals/open-path', { path }).catch(
            () => undefined,
          )
        }),
      )
    }
    term.open(element)
    freshLinks(term)
    const renderer = loadRenderer(term, touch, (fallback) => {
      element.dataset.renderer = fallback
    })
    element.dataset.renderer = renderer
    setXterm({ term, fit, search, renderer })
    return () => {
      setXterm(null)
      term.dispose()
    }
  }, [container])

  useEffect(() => {
    if (!xterm || xterm.term.options.fontSize === fontSize) return
    xterm.term.options.fontSize = fontSize
  }, [xterm, fontSize])

  return xterm
}
