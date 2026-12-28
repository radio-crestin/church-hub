import { fetcher } from '../../../utils/fetcher'
import type { ContentType } from '../constants/content-types'
import type {
  OBSConfig,
  OBSScene,
  OBSStatus,
  ObsNeeds,
  SceneAutomationState,
  SceneShortcut,
  StartStreamResponse,
} from '../types'

export async function getOBSStatus(): Promise<OBSStatus> {
  const response = await fetcher<{ data: OBSStatus }>(
    '/api/livestream/obs/status',
  )
  return response.data
}

/** Connects at the saved address; an OBS on this computer is set up on the way. What it still needs, null once connected. */
export async function connectToOBS(): Promise<ObsNeeds | null> {
  const response = await fetcher<{ data: { needs: ObsNeeds | null } }>(
    '/api/livestream/obs/connect',
    { method: 'POST' },
  )
  return response.data.needs
}

export async function disconnectFromOBS(): Promise<OBSStatus> {
  const response = await fetcher<{ data: OBSStatus }>(
    '/api/livestream/obs/disconnect',
    { method: 'POST' },
  )
  return response.data
}

export async function getOBSScenes(visibleOnly = false): Promise<OBSScene[]> {
  const response = await fetcher<{ data: OBSScene[] }>(
    `/api/livestream/obs/scenes${visibleOnly ? '?visible=true' : ''}`,
  )
  return response.data
}

export async function updateOBSScene(
  id: number,
  data: {
    displayName?: string
    isVisible?: boolean
    shortcuts?: string[]
    contentTypes?: ContentType[]
  },
): Promise<OBSScene> {
  const response = await fetcher<{ data: OBSScene }>(
    `/api/livestream/obs/scenes/${id}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    },
  )
  return response.data
}

export async function getSceneShortcuts(): Promise<SceneShortcut[]> {
  const response = await fetcher<{ data: SceneShortcut[] }>(
    '/api/livestream/obs/shortcuts',
  )
  return response.data
}

export async function reorderOBSScenes(
  sceneIds: number[],
): Promise<OBSScene[]> {
  const response = await fetcher<{ data: OBSScene[] }>(
    '/api/livestream/obs/scenes/reorder',
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sceneIds }),
    },
  )
  return response.data
}

export async function createOBSScene(sceneName: string): Promise<OBSScene> {
  const response = await fetcher<{ data: OBSScene }>(
    '/api/livestream/obs/scenes',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sceneName }),
    },
  )
  return response.data
}

export async function deleteOBSScene(id: number): Promise<void> {
  await fetcher<{ data: { success: boolean } }>(
    `/api/livestream/obs/scenes/${id}`,
    { method: 'DELETE' },
  )
}

export async function syncOBSScenes(): Promise<OBSScene[]> {
  const response = await fetcher<{ data: OBSScene[] }>(
    '/api/livestream/obs/scenes/sync',
    { method: 'POST' },
  )
  return response.data
}

export async function switchOBSScene(
  sceneName: string,
): Promise<{ success: boolean; sceneName: string }> {
  const response = await fetcher<{
    data: { success: boolean; sceneName: string }
  }>(`/api/livestream/obs/scene/${encodeURIComponent(sceneName)}`, {
    method: 'POST',
  })
  return response.data
}

export async function startStream(): Promise<StartStreamResponse> {
  const response = await fetcher<{ data: StartStreamResponse }>(
    '/api/livestream/obs/stream/start',
    { method: 'POST' },
  )
  return response.data
}

export async function stopStream(): Promise<{ success: boolean }> {
  const response = await fetcher<{ data: { success: boolean } }>(
    '/api/livestream/obs/stream/stop',
    { method: 'POST' },
  )
  return response.data
}

export async function getOBSConfig(): Promise<OBSConfig> {
  const response = await fetcher<{ data: OBSConfig }>(
    '/api/livestream/obs/config',
  )
  return response.data
}

export async function updateOBSConfig(
  config: Partial<OBSConfig>,
): Promise<OBSConfig> {
  const response = await fetcher<{ data: OBSConfig }>(
    '/api/livestream/obs/config',
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    },
  )
  return response.data
}

export async function getSceneAutomation(): Promise<SceneAutomationState> {
  const response = await fetcher<{ data: SceneAutomationState }>(
    '/api/livestream/obs/scene-automation',
  )
  return response.data
}

export async function updateSceneAutomation(
  enabled: boolean,
): Promise<SceneAutomationState> {
  const response = await fetcher<{ data: SceneAutomationState }>(
    '/api/livestream/obs/scene-automation',
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    },
  )
  return response.data
}
