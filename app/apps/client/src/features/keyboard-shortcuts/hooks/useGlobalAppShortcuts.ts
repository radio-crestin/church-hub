import {
  type ShortcutHandler,
  unregisterAll,
} from '@tauri-apps/plugin-global-shortcut'
import i18n from 'i18next'
import { useEffect, useRef } from 'react'

import { createLogger } from '~/utils/logger'
import { useIsAppFrontmost } from './useIsAppFrontmost'
import { isMIDIShortcut } from '../midi/utils'
import type {
  GlobalShortcutActionId,
  GlobalShortcutsConfig,
  ShortcutKind,
} from '../types'
import {
  isGlobalRecordingActive,
  offerKeyToPage,
  shortcutScope,
} from '../utils'
import {
  type DesktopKey,
  desktopHoldsKeys,
  holdDesktopKeys,
  releaseDesktopKeys,
} from '../utils/desktopKeys'
import { registerTrackedShortcut } from '../utils/registerTrackedShortcut'

const logger = createLogger('app:keyboard:global')

// Check if we're running in Tauri mode
const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

interface SceneShortcut {
  shortcut: string
  sceneName: string
}

interface SidebarShortcut {
  shortcut: string
  itemId: string
  route: string
  focusSearchOnNavigate: boolean
  displayName: string
}

interface UseGlobalAppShortcutsOptions {
  shortcuts: GlobalShortcutsConfig
  sceneShortcuts: SceneShortcut[]
  sidebarShortcuts: SidebarShortcut[]
  /**
   * Keys that pages bound to their own presentation actions. Registered once
   * each, however many pages share them; the handler gets the key and decides
   * what it means from the page that is open.
   */
  pageShortcuts?: string[]
  onStartLive: () => void
  onStopLive: () => void
  onShowSlide: () => void
  /** Called with the key that was pressed, e.g. "F2". */
  onNextSlide: (shortcut: string) => void
  onPrevSlide: (shortcut: string) => void
  onSceneSwitch: (sceneName: string) => void
  onSidebarNavigation: (route: string, focusSearch: boolean) => void
  onPageShortcut?: (shortcut: string) => void
  /** Ref to check if a ShortcutRecorder is currently recording */
  isRecordingRef?: React.RefObject<boolean>
  /** Whether any ShortcutRecorder is currently recording (reactive state) */
  isRecording?: boolean
}

export function useGlobalAppShortcuts({
  shortcuts,
  sceneShortcuts,
  sidebarShortcuts,
  pageShortcuts = [],
  onStartLive,
  onStopLive,
  onShowSlide,
  onNextSlide,
  onPrevSlide,
  onSceneSwitch,
  onSidebarNavigation,
  onPageShortcut,
  isRecordingRef,
  isRecording = false,
}: UseGlobalAppShortcutsOptions) {
  // Use refs to always have current handlers without causing re-registration
  const handlersRef = useRef({
    onStartLive,
    onStopLive,
    onShowSlide,
    onNextSlide,
    onPrevSlide,
    onSceneSwitch,
    onSidebarNavigation,
    onPageShortcut,
  })

  // Keep handlers ref updated
  useEffect(() => {
    handlersRef.current = {
      onStartLive,
      onStopLive,
      onShowSlide,
      onNextSlide,
      onPrevSlide,
      onSceneSwitch,
      onSidebarNavigation,
      onPageShortcut,
    }
  }, [
    onStartLive,
    onStopLive,
    onShowSlide,
    onNextSlide,
    onPrevSlide,
    onSceneSwitch,
    onSidebarNavigation,
    onPageShortcut,
  ])

  // App-level keys are only held while Church Hub is the app in front
  const isFrontmost = useIsAppFrontmost()

  // Use JSON stringified config as dependency to avoid object reference issues
  const shortcutsJson = JSON.stringify(shortcuts)
  const sceneShortcutsJson = JSON.stringify(sceneShortcuts)
  const sidebarShortcutsJson = JSON.stringify(sidebarShortcuts)
  const pageShortcutsJson = JSON.stringify(pageShortcuts)

  useEffect(() => {
    // Skip if not running in Tauri (global shortcuts require Tauri)
    if (!isTauri) {
      logger.debug('Skipping global shortcuts - not running in Tauri')
      return
    }

    // Skip registration during recording - this allows keys to reach the input field
    if (isRecording) {
      logger.debug(
        'Skipping shortcut registration - recording in progress, unregistering all',
      )
      unregisterAll().catch((error) => {
        logger.debug('Failed to unregister shortcuts during recording:', error)
      })
      if (desktopHoldsKeys) {
        releaseDesktopKeys().catch((error) => {
          logger.error('Failed to release the desktop’s keys:', error)
        })
      }
      return
    }

    let isCancelled = false

    const registerAllShortcuts = async () => {
      const config: GlobalShortcutsConfig = JSON.parse(shortcutsJson)
      const scenes: SceneShortcut[] = JSON.parse(sceneShortcutsJson)
      const sidebarItems: SidebarShortcut[] = JSON.parse(sidebarShortcutsJson)
      const pageKeys: string[] = JSON.parse(pageShortcutsJson)

      try {
        // Unregister all existing shortcuts first
        await unregisterAll()
        logger.debug('Unregistered all previous shortcuts')

        if (isCancelled) return

        // Each key works where the user chose (shortcutScope). A "system" key
        // is held OS-wide all the time, so it works from any program. An "app"
        // key is held only while a Church Hub window has the keyboard, so the
        // program in front keeps it otherwise (e.g. F1–F12 for BibleShow).
        // App-level sidebar keys are never held: the page runs them itself
        // (useSidebarShortcutKeys). MIDI pads are never held here: they are
        // not keyboard keys. The server's MIDI listener runs them from any
        // program, whatever the scopes say (service/midi/shortcuts.ts).
        const isHeld = (shortcut: string, kind: ShortcutKind) =>
          !isMIDIShortcut(shortcut) &&
          (shortcutScope(config, shortcut, kind) === 'system' ||
            (kind !== 'sidebar' && isFrontmost))
        if (!isFrontmost) {
          logger.debug(
            'Church Hub is behind another app: app-level keys released',
          )
        }

        // On Linux the desktop is asked for the "system" keys, all at once,
        // after the others are registered (see desktopKeys).
        const desktopKeys: DesktopKey[] = []
        const hold = async (
          shortcut: string,
          kind: ShortcutKind,
          description: string,
          handler: ShortcutHandler,
        ) => {
          if (
            !desktopHoldsKeys ||
            shortcutScope(config, shortcut, kind) !== 'system'
          ) {
            await registerTrackedShortcut(shortcut, handler)
          } else if (!desktopKeys.some((held) => held.shortcut === shortcut)) {
            desktopKeys.push({ shortcut, description, handler })
          }
        }

        // Register global app shortcuts
        const actionHandlers: Record<
          GlobalShortcutActionId,
          (shortcut: string) => void
        > = {
          startLive: () => handlersRef.current.onStartLive(),
          stopLive: () => handlersRef.current.onStopLive(),
          showSlide: () => handlersRef.current.onShowSlide(),
          nextSlide: (shortcut) => handlersRef.current.onNextSlide(shortcut),
          prevSlide: (shortcut) => handlersRef.current.onPrevSlide(shortcut),
        }

        // Track registered shortcuts to avoid duplicates
        // When startLive and stopLive share the same shortcut, use startLive handler (has toggle logic)
        const registeredShortcuts = new Set<string>()

        // Get startLive shortcuts to detect shared shortcuts with stopLive
        const startLiveShortcuts = new Set(
          config.actions?.startLive?.enabled
            ? config.actions.startLive.shortcuts
            : [],
        )

        if (config.actions) {
          for (const [actionId, actionConfig] of Object.entries(
            config.actions,
          )) {
            if (!actionConfig.enabled) continue
            const label = i18n.t(
              `settings:sections.shortcuts.actions.${actionId}.label`,
            )

            for (const shortcut of actionConfig.shortcuts) {
              if (!shortcut || !isHeld(shortcut, 'action')) continue
              if (isCancelled) return

              // Skip if already registered (handles shared startLive/stopLive shortcuts)
              if (registeredShortcuts.has(shortcut)) {
                // For stopLive shortcuts that are also in startLive, startLive handles toggle
                if (
                  actionId === 'stopLive' &&
                  startLiveShortcuts.has(shortcut)
                ) {
                  logger.debug(
                    `Shortcut ${shortcut} shared with startLive - using toggle behavior`,
                  )
                }
                continue
              }

              // For stopLive-only shortcuts, still register them (for dedicated stop button)
              // For startLive shortcuts (including shared ones), use the toggle handler
              const effectiveHandler =
                actionId === 'stopLive' && startLiveShortcuts.has(shortcut)
                  ? actionHandlers.startLive // Use toggle handler for shared shortcuts
                  : actionHandlers[actionId as GlobalShortcutActionId]

              try {
                await hold(shortcut, 'action', label, (event) => {
                  if (event.state === 'Pressed') {
                    // Skip if recording a new shortcut (check both global state and ref)
                    if (isGlobalRecordingActive() || isRecordingRef?.current) {
                      logger.debug(
                        `Skipping shortcut ${shortcut} - recording in progress`,
                      )
                      return
                    }
                    logger.info(
                      `App shortcut triggered: ${shortcut} -> ${actionId}`,
                    )
                    effectiveHandler(shortcut)
                  }
                })
                registeredShortcuts.add(shortcut)
                logger.info(
                  `Registered app shortcut: ${shortcut} -> ${actionId}`,
                )
              } catch (error) {
                logger.error(
                  `Failed to register app shortcut ${shortcut}:`,
                  error,
                )
              }
            }
          }
        }

        // Register scene shortcuts
        for (const { shortcut, sceneName } of scenes) {
          if (!shortcut || !isHeld(shortcut, 'scene')) continue
          if (isCancelled) return

          try {
            await hold(shortcut, 'scene', sceneName, (event) => {
              if (event.state === 'Pressed') {
                // Skip if recording a new shortcut (check both global state and ref)
                if (isGlobalRecordingActive() || isRecordingRef?.current) {
                  logger.debug(
                    `Skipping scene shortcut ${shortcut} - recording in progress`,
                  )
                  return
                }
                logger.info(
                  `Scene shortcut triggered: ${shortcut} -> ${sceneName}`,
                )
                handlersRef.current.onSceneSwitch(sceneName)
              }
            })
            logger.info(
              `Registered scene shortcut: ${shortcut} -> ${sceneName}`,
            )
          } catch (error) {
            logger.error(
              `Failed to register scene shortcut ${shortcut}:`,
              error,
            )
          }
        }

        // Register sidebar navigation shortcuts the user set to work from any
        // program; the rest are run by the page (see isHeld above).
        for (const {
          shortcut,
          route,
          focusSearchOnNavigate,
          displayName,
        } of sidebarItems) {
          if (!shortcut || !isHeld(shortcut, 'sidebar')) continue
          if (isCancelled) return

          try {
            await hold(shortcut, 'sidebar', displayName, (event) => {
              if (event.state === 'Pressed') {
                // Skip if recording a new shortcut (check both global state and ref)
                if (isGlobalRecordingActive() || isRecordingRef?.current) {
                  logger.debug(
                    `Skipping sidebar shortcut ${shortcut} - recording in progress`,
                  )
                  return
                }
                if (offerKeyToPage(shortcut)) {
                  logger.debug(
                    `Sidebar shortcut ${shortcut} taken by the open page`,
                  )
                  return
                }
                logger.info(
                  `Sidebar shortcut triggered: ${shortcut} -> ${displayName} (${route})`,
                )
                handlersRef.current.onSidebarNavigation(
                  route,
                  focusSearchOnNavigate,
                )
              }
            })
            logger.info(
              `Registered sidebar shortcut: ${shortcut} -> ${displayName}`,
            )
          } catch (error) {
            logger.error(
              `Failed to register sidebar shortcut ${shortcut}:`,
              error,
            )
          }
        }

        // Register page-scoped shortcuts: one registration per key, whatever
        // number of pages bound it. A key a global action already owns is
        // left to that action — the settings refuse such a conflict anyway.
        const slideKeyLabel = i18n.t('settings:sections.shortcuts.pageSlideKey')
        for (const shortcut of new Set(pageKeys)) {
          if (!shortcut || registeredShortcuts.has(shortcut)) continue
          if (!isHeld(shortcut, 'page')) continue
          if (isCancelled) return

          try {
            await hold(shortcut, 'page', slideKeyLabel, (event) => {
              if (event.state === 'Pressed') {
                if (isGlobalRecordingActive() || isRecordingRef?.current) {
                  logger.debug(
                    `Skipping page shortcut ${shortcut} - recording in progress`,
                  )
                  return
                }
                logger.info(`Page shortcut triggered: ${shortcut}`)
                handlersRef.current.onPageShortcut?.(shortcut)
              }
            })
            registeredShortcuts.add(shortcut)
            logger.info(`Registered page shortcut: ${shortcut}`)
          } catch (error) {
            logger.error(`Failed to register page shortcut ${shortcut}:`, error)
          }
        }

        if (desktopHoldsKeys) {
          if (isCancelled) return
          const left = await holdDesktopKeys(desktopKeys)
          for (const { shortcut, handler } of left) {
            if (isCancelled) return
            try {
              await registerTrackedShortcut(shortcut, handler)
            } catch (error) {
              logger.error(`Failed to register shortcut ${shortcut}:`, error)
            }
          }
        }

        logger.info('All shortcuts registered successfully')
      } catch (error) {
        logger.error('Failed to register shortcuts:', error)
      }
    }

    registerAllShortcuts()

    return () => {
      isCancelled = true
      // Only attempt cleanup if Tauri is still available
      if (isTauri) {
        unregisterAll().catch((error) => {
          // Ignore errors during cleanup (common during HMR)
          logger.debug('Cleanup shortcuts skipped:', error)
        })
      }
    }
  }, [
    shortcutsJson,
    sceneShortcutsJson,
    sidebarShortcutsJson,
    pageShortcutsJson,
    isRecording,
    isFrontmost,
  ])

  // The desktop keeps its keys while the effect above runs again, so it isn't
  // asked twice; they are let go with the app's own when this goes away.
  useEffect(() => {
    if (!isTauri || !desktopHoldsKeys) return
    return () => {
      releaseDesktopKeys().catch((error) => {
        logger.debug('Cleanup desktop keys skipped:', error)
      })
    }
  }, [])
}
