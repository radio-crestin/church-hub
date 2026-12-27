import type { Page } from '@playwright/test'

import { pinShellServerPort } from './desktop-shell-port'

/**
 * Stands in for the desktop shell in a browser, which has no webviews: it
 * records what the app asks of it, keeps the windows the app creates (so a
 * second open finds the first) until it closes them, refuses (as its capabilities do) the JS
 * webview show/hide/focus calls, and can send the app an event as the shell
 * would (`emitShellEvent`).
 */

/** JS webview calls the shell's capabilities do not grant the main window. */
export const REFUSED = [
  'plugin:webview|webview_show',
  'plugin:webview|webview_hide',
  'plugin:webview|set_webview_focus',
]

export interface ShellCall {
  command: string
  args: Record<string, unknown>
  /** The invoke's headers, as a raw-body command gets its metadata. */
  headers?: Record<string, string>
}

interface FakeShellOptions {
  /** More commands the shell refuses, as a window's capabilities would. */
  refuse?: string[]
  /** What the shell answers to a command, e.g. the path a dialog picked. */
  answers?: Record<string, unknown>
  /** The label of the window this page is in, and of all that are open. */
  windowLabel?: string
  openWindows?: string[]
}

export async function fakeDesktopShell(
  page: Page,
  {
    refuse = [],
    answers = {},
    windowLabel = 'main',
    openWindows = [windowLabel],
  }: FakeShellOptions = {},
): Promise<void> {
  await pinShellServerPort(page)
  await page.addInitScript(
    ({ refused, answers, windowLabel, windows }) => {
      const calls: Array<{
        command: string
        args: unknown
        headers?: Record<string, string>
      }> = []
      const webviews = windows.map((label) => ({ windowLabel: label, label }))
      const callbacks = new Map<number, (payload: unknown) => void>()
      const listeners: Array<{ event: string; handler: number }> = []
      const channels: Array<{ event: string; id: number; sent: number }> = []
      let nextCallback = 1
      Object.assign(window, {
        __shellCalls: calls,
        __shellAnswers: answers,
        __emitShellEvent: (event: string, payload: unknown) => {
          for (const listener of listeners.filter((l) => l.event === event)) {
            callbacks.get(listener.handler)?.({ event, id: 0, payload })
          }
          for (const channel of channels.filter((c) => c.event === event)) {
            const index = channel.sent++
            callbacks.get(channel.id)?.({ index, message: payload })
          }
        },
        __TAURI__: {},
        __TAURI_EVENT_PLUGIN_INTERNALS__: {
          unregisterListener: () => undefined,
        },
        __TAURI_INTERNALS__: {
          metadata: {
            currentWindow: { label: windowLabel },
            currentWebview: { windowLabel, label: windowLabel },
          },
          transformCallback: (callback: (payload: unknown) => void) => {
            const id = nextCallback++
            callbacks.set(id, callback)
            return id
          },
          unregisterCallback: (id: number) => callbacks.delete(id),
          convertFileSrc: (path: string) => path,
          invoke: async (
            command: string,
            args?: Record<string, unknown>,
            options?: { headers?: Record<string, string> },
          ) => {
            calls.push({
              command,
              args: JSON.parse(JSON.stringify(args ?? {})),
              headers: options?.headers,
            })
            if (refused.includes(command)) {
              throw new Error(`${command} not allowed by ACL`)
            }
            if (command in answers) return answers[command]
            switch (command) {
              case 'get_server_config':
                return { serverPort: Number(window.location.port) }
              case 'create_child_webview':
                webviews.push({
                  windowLabel: 'main',
                  label: String(args?.label),
                })
                return null
              case 'close_child_webview': {
                const closed = webviews.findIndex(
                  (w) => w.label === args?.label,
                )
                if (closed >= 0) webviews.splice(closed, 1)
                return null
              }
              case 'plugin:event|listen':
                listeners.push({
                  event: String(args?.event),
                  handler: Number(args?.handler),
                })
                return listeners.length
              case 'plugin:notification|register_listener': {
                const { id } = args?.handler as { id: number }
                channels.push({ event: String(args?.event), id, sent: 0 })
                return null
              }
              case 'plugin:webview|create_webview_window': {
                const { label } = args?.options as { label: string }
                windows.push(label)
                webviews.push({ windowLabel: label, label })
                return null
              }
              case 'plugin:window|close': {
                const label = String(args?.label)
                windows.splice(windows.indexOf(label), 1)
                webviews.splice(
                  webviews.findIndex((w) => w.windowLabel === label),
                  1,
                )
                return null
              }
              case 'plugin:webview|get_all_webviews':
                return webviews
              case 'plugin:window|get_all_windows':
                return windows
              default:
                return null
            }
          },
        },
      })
    },
    {
      refused: [...REFUSED, ...refuse],
      answers,
      windowLabel,
      windows: openWindows,
    },
  )
}

export async function shellCalls(page: Page): Promise<ShellCall[]> {
  return page.evaluate(
    () => (window as unknown as { __shellCalls: ShellCall[] }).__shellCalls,
  )
}

/** Changes what the shell answers from now on, e.g. the monitors attached. */
export async function setShellAnswer(
  page: Page,
  command: string,
  answer: unknown,
): Promise<void> {
  await page.evaluate(
    ([name, value]) => {
      const { __shellAnswers } = window as unknown as {
        __shellAnswers: Record<string, unknown>
      }
      __shellAnswers[name as string] = value
    },
    [command, answer] as const,
  )
}

/** The labels of the windows open now. */
export async function shellWindows(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    (
      window as unknown as {
        __TAURI_INTERNALS__: {
          invoke: (command: string) => Promise<string[]>
        }
      }
    ).__TAURI_INTERNALS__.invoke('plugin:window|get_all_windows'),
  )
}

/** Sends the app an event, as the desktop shell's `app.emit` or its notification plugin would. */
export async function emitShellEvent(
  page: Page,
  event: string,
  payload: unknown,
): Promise<void> {
  await page.evaluate(
    ([name, data]) =>
      (
        window as unknown as {
          __emitShellEvent: (event: string, payload: unknown) => void
        }
      ).__emitShellEvent(name as string, data),
    [event, payload] as const,
  )
}
