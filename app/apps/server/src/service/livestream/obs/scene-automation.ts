import { eq } from 'drizzle-orm'

import type { ContentType, LiveContentType } from './content-types'
import { broadcastOBSCurrentScene } from './index'
import { switchScene } from './scenes'
import { obsConnection } from './websocket-client'
import { getDatabase } from '../../../db'
import { obsScenes, sceneAutomationState } from '../../../db/schema'
import { writeSoon } from '../../../db/writeSoon'
import { mayRun } from '../../automations/gate/mayRun'
import { isPaused } from '../../automations/gate/pausedTypes'
import { contentSceneKey } from '../../automations/providers/contentSceneKey'
import { recordRun } from '../../automations/runs/recordRun'
import type { RunResult } from '../../automations/types'
import { isSyncTestRunning } from '../../mixing/obs/run/isSyncTestRunning'
import type { OBSScene, SceneAutomationState } from '../types'

const DEBUG = process.env.DEBUG === 'true'

function log(level: 'debug' | 'info' | 'warning' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: logging utility
  console.log(`[${level.toUpperCase()}] [scene-automation] ${message}`)
}

function parseContentTypes(contentTypesJson: string): ContentType[] {
  try {
    return JSON.parse(contentTypesJson) as ContentType[]
  } catch {
    return []
  }
}

/** The state, once read. It lives in memory: the database keeps it for the next start. */
let kept: SceneAutomationState | null = null

/** After another database took this one's place: its own state is read. */
export function forgetSceneAutomationState(): void {
  kept = null
}

/**
 * Gets the current scene automation state
 */
export function getSceneAutomationState(): SceneAutomationState {
  kept ??= readSceneAutomationState()
  return kept
}

function readSceneAutomationState(): SceneAutomationState {
  const db = getDatabase()
  const record = db
    .select()
    .from(sceneAutomationState)
    .where(eq(sceneAutomationState.id, 1))
    .get()

  if (!record) {
    return {
      isEnabled: true,
      previousSceneName: null,
      currentAutoScene: null,
      lastContentType: null,
    }
  }

  return {
    isEnabled: record.isEnabled,
    previousSceneName: record.previousSceneName,
    currentAutoScene: record.currentAutoScene,
    lastContentType: record.lastContentType as LiveContentType | null,
  }
}

/**
 * Enables or disables scene automation
 */
export function setSceneAutomationEnabled(
  enabled: boolean,
): SceneAutomationState {
  updateAutomationState({
    isEnabled: enabled,
    // Turned off, it has no scene to go back to.
    ...(!enabled && NO_SCENE),
  })
  return getSceneAutomationState()
}

/**
 * Gets the first scene configured for the given content type
 * Returns the scene with the lowest sortOrder (highest priority)
 */
export function getSceneForContentType(
  contentType: ContentType,
): OBSScene | null {
  const db = getDatabase()
  const scenes = db.select().from(obsScenes).orderBy(obsScenes.sortOrder).all()

  for (const scene of scenes) {
    const contentTypes = parseContentTypes(scene.contentTypes)
    if (contentTypes.includes(contentType)) {
      const currentScene = obsConnection.getCurrentScene()
      return {
        id: scene.id,
        obsSceneName: scene.obsSceneName,
        displayName: scene.displayName,
        isVisible: scene.isVisible,
        sortOrder: scene.sortOrder,
        shortcuts: JSON.parse(scene.shortcuts) as string[],
        contentTypes,
        isCurrent: scene.obsSceneName === currentScene,
      }
    }
  }

  return null
}

const NO_SCENE = {
  previousSceneName: null,
  currentAutoScene: null,
  lastContentType: null,
}

/** Changes the state, now, and saves it a moment later: a slide change never waits for it. */
function updateAutomationState(change: Partial<SceneAutomationState>): void {
  const state = { ...getSceneAutomationState(), ...change }
  kept = state
  writeSoon('scene-automation', () => {
    getDatabase()
      .update(sceneAutomationState)
      .set({ ...state, updatedAt: new Date() })
      .where(eq(sceneAutomationState.id, 1))
      .run()
  })
}

/** Notes in Automations what a kind of content did to OBS. */
const noteSwitch = (content: ContentType, result: RunResult) =>
  recordRun({
    type: 'scenes',
    automations: [contentSceneKey(content)],
    cause: { kind: 'content', content },
    result,
  })

/**
 * Handles content type changes and automatically switches scenes if configured
 * This is the main entry point called when presentation state changes
 */
export async function handleContentTypeChange(
  contentType: LiveContentType,
  isPresenting: boolean,
): Promise<void> {
  const state = getSceneAutomationState()
  log(
    'debug',
    `handleContentTypeChange: contentType=${contentType}, isPresenting=${isPresenting}, state=${JSON.stringify(state)}`,
  )

  // Skip if automation is disabled
  if (!state.isEnabled) {
    log('debug', 'Scene automation is disabled, skipping')
    return
  }

  // Paused in Automations: people switch the scenes, and nothing goes back to one from before.
  if (isPaused('scenes')) {
    if (state.currentAutoScene || state.lastContentType) {
      updateAutomationState(NO_SCENE)
    }
    return
  }

  // A camera sync test holds OBS: a switch now would spoil its recording and
  // remember its own scene as the one to go back to.
  if (isSyncTestRunning()) {
    log('info', `Camera sync test running: ${contentType} switches no scene`)
    return
  }

  // If not presenting, revert to previous scene if we were in auto mode, then clear state
  if (!isPresenting) {
    if (state.currentAutoScene && state.previousSceneName) {
      log(
        'info',
        `Not presenting, reverting to previous scene: ${state.previousSceneName}`,
      )
      try {
        await switchScene(state.previousSceneName)
        broadcastOBSCurrentScene(state.previousSceneName)
      } catch (error) {
        log('error', `Failed to revert scene: ${error}`)
      }
    }
    updateAutomationState(NO_SCENE)
    return
  }

  // A program scene item has already switched OBS to its own scene. Only note
  // that it went live: whatever follows it is then a change of content and
  // switches to its own scene again (a song after a "Solo" scene item).
  if (contentType === 'scene') {
    log('info', `Program scene item live (was ${state.lastContentType})`)
    updateAutomationState({ lastContentType: 'scene' })
    return
  }

  // Skip if content type hasn't changed
  if (state.lastContentType === contentType) {
    log('debug', `Content type unchanged: ${contentType}`)
    return
  }

  log(
    'info',
    `Content type changed: ${state.lastContentType} -> ${contentType}`,
  )

  // Find scene configured for this content type
  const targetScene = mayRun('scenes', contentSceneKey(contentType))
    ? getSceneForContentType(contentType)
    : null
  const currentOBSScene = obsConnection.getCurrentScene()

  if (targetScene) {
    // We have a scene configured for this content type
    if (targetScene.obsSceneName !== currentOBSScene) {
      // Save the previous scene if we don't have one yet
      if (!state.previousSceneName && currentOBSScene) {
        log('info', `Saving previous scene: ${currentOBSScene}`)
        updateAutomationState({ previousSceneName: currentOBSScene })
      }

      // Switch to the target scene
      log(
        'info',
        `Auto-switching to scene: ${targetScene.displayName} (${targetScene.obsSceneName})`,
      )
      try {
        await switchScene(targetScene.obsSceneName)
        broadcastOBSCurrentScene(targetScene.obsSceneName)
        updateAutomationState({
          currentAutoScene: targetScene.obsSceneName,
          lastContentType: contentType,
        })
        noteSwitch(contentType, {
          kind: 'sceneSwitched',
          scene: targetScene.obsSceneName,
        })
      } catch (error) {
        log('error', `Failed to switch scene: ${error}`)
        noteSwitch(contentType, { kind: 'failed', error: String(error) })
      }
    } else {
      // Already on the correct scene - save previous scene if we don't have one
      if (!state.previousSceneName && currentOBSScene) {
        log(
          'info',
          `Saving previous scene (already on target): ${currentOBSScene}`,
        )
      }
      updateAutomationState({
        ...(!state.previousSceneName && currentOBSScene
          ? { previousSceneName: currentOBSScene }
          : {}),
        currentAutoScene: targetScene.obsSceneName,
        lastContentType: contentType,
      })
    }
  } else {
    // No scene configured for this content type
    if (state.currentAutoScene && state.previousSceneName) {
      // We were in auto mode, revert to previous scene
      log(
        'info',
        `No scene for ${contentType}, reverting to previous: ${state.previousSceneName}`,
      )
      try {
        await switchScene(state.previousSceneName)
        broadcastOBSCurrentScene(state.previousSceneName)
      } catch (error) {
        log('error', `Failed to revert scene: ${error}`)
      }
      updateAutomationState({
        previousSceneName: null,
        currentAutoScene: null,
        lastContentType: contentType,
      })
    } else if (state.currentAutoScene) {
      // Stale auto scene with no previous scene - clear the stale state
      log(
        'info',
        `Clearing stale auto scene: ${state.currentAutoScene} (no previous scene to revert to)`,
      )
      updateAutomationState({
        currentAutoScene: null,
        lastContentType: contentType,
      })
    } else {
      // Just update the last content type
      updateAutomationState({ lastContentType: contentType })
    }
  }
}

/**
 * Resets the automation state (clears previous scene and auto scene tracking)
 */
export function resetAutomationState(): void {
  updateAutomationState(NO_SCENE)
}
