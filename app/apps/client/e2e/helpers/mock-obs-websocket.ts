import { createHash } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { type WebSocket, WebSocketServer } from 'ws'

/**
 * A local stand-in for OBS's WebSocket server (protocol v5):
 * it greets, identifies and answers every request (it refuses a start and new
 * stream settings while its stream is on, as OBS does), and StartStream /
 * StopStream switch its stream on and off, so a spec can start and stop a
 * livestream without OBS. The other methods play what an operator does in
 * OBS itself, sending the events OBS sends.
 */
export interface MockObs {
  port: number
  close: () => Promise<void>
  /** The operator picks a scene in OBS. */
  selectScene: (sceneName: string) => void
  /** The operator deletes a scene in OBS (or renames it: its old name is gone). */
  removeScene: (sceneName: string) => void
  /** The scene OBS shows now (SetCurrentProgramScene, or the operator's pick). */
  currentScene: () => string
  /** The stream goes live or ends, through OBS's in-between state. */
  setStreaming: (active: boolean) => void
  /** The operator starts the stream in OBS and nobody answers: it ends before it began. */
  failToConnect: () => void
  /** The stream's connection broke: OBS tries again, its stream still on. */
  loseConnection: () => void
  /** Whether OBS's stream is on, one that tries to connect again too. */
  isStreaming: () => boolean
  setRecording: (active: boolean) => void
  /** Where OBS streams to (Settings › Stream), as Church Hub last set it. */
  streamService: () => StreamService
  /** The operator changes OBS's Settings › Stream by hand. */
  setStreamService: (service: StreamService) => void
  /** Plays another OBS version (GetVersion). */
  setObsVersion: (version: string) => void
  /** OBS's inputs now: what Church Hub created, their settings and mute. */
  inputs: () => MockInput[]
  /** The operator adds an input in OBS (a microphone, a browser source), and to these scenes and groups. */
  addInput: (input: MockInput, scenes?: string[]) => void
  /** The operator makes a group in a scene: OBS answers what is in it like a scene's. */
  addGroup: (group: string, scene: string) => void
  /** The sources of each scene and group. */
  sceneItems: () => Record<string, string[]>
  /** The scenes and groups a source is visible in. */
  shownIn: (sourceName: string) => string[]
  /** Shows or hides a source, as the operator's eye button does. */
  setShown: (scene: string, sourceName: string, shown: boolean) => void
  /** Every request Church Hub made, in order: its type and the source, scene or item it names. */
  requests: () => string[]
}

export interface MockInput {
  inputName: string
  inputKind: string
  inputSettings: Record<string, unknown>
  muted: boolean
}

interface SceneItem {
  sceneItemId: number
  sourceName: string
  sceneItemEnabled: boolean
  isGroup: boolean
}

export interface StreamService {
  streamServiceType: string
  streamServiceSettings: Record<string, unknown>
}

/** OBS set up for YouTube, as before Church Hub changes anything. */
export const OBS_YOUTUBE_SERVICE: StreamService = {
  streamServiceType: 'rtmp_common',
  streamServiceSettings: {
    service: 'YouTube - RTMPS',
    server: 'rtmps://a.rtmps.youtube.com:443/live2',
    key: 'obs-own-youtube-key',
  },
}

interface MockObsOptions {
  /** Already streaming when Church Hub connects. */
  streaming?: boolean
  /**
   * Called when Church Hub starts or stops OBS's stream, with where OBS
   * streams to: a spec pushes a stream there, as OBS would.
   */
  onStream?: (active: boolean, service: StreamService) => void
  /** OBS's scenes (GetSceneList); none by default. */
  scenes?: string[]
  /** Its WebSocket server's port; a free one by default. */
  port?: number
  /** What it asks for; without one, whoever comes is let in. */
  password?: string
  /** How long OBS takes to answer; two callers at once then cross, as with a real one. */
  answerAfterMs?: number
}

const OP = {
  Hello: 0,
  Identify: 1,
  Identified: 2,
  Event: 5,
  Request: 6,
  RequestResponse: 7,
}

/** What OBS says when it asks for its password, and the only right answer to it. */
const ASKED = { salt: 'salt', challenge: 'challenge' }
const sha256 = (text: string) =>
  createHash('sha256').update(text).digest('base64')
const answerTo = (password: string) =>
  sha256(sha256(password + ASKED.salt) + ASKED.challenge)

/** What OBS refuses while its stream is on (RequestStatus::OutputRunning). */
const WHILE_NOT_STREAMING = ['StartStream', 'SetStreamServiceSettings']
const OUTPUT_RUNNING = 500

export async function startMockObs({
  streaming: streamingAtStart = false,
  onStream,
  scenes = [],
  port: wantedPort = 0,
  password,
  answerAfterMs = 0,
}: MockObsOptions = {}): Promise<MockObs> {
  const inputs = new Map<string, MockInput>()
  const items = new Map<string, SceneItem[]>(scenes.map((name) => [name, []]))
  const groups = new Set<string>()
  const requests: string[] = []
  let lastItemId = 0
  const addItem = (scene: string, sourceName: string, isGroup = false) =>
    items.get(scene)?.push({
      sceneItemId: ++lastItemId,
      sourceName,
      sceneItemEnabled: true,
      isGroup,
    })
  let streaming = streamingAtStart
  let streamService: StreamService = structuredClone(OBS_YOUTUBE_SERVICE)
  let recording = false
  let scene = 'Live'
  let obsVersion = '31.0.2'
  const server = new WebSocketServer({
    host: '127.0.0.1',
    port: wantedPort,
    handleProtocols: () => 'obswebsocket.json',
  })

  const send = (ws: WebSocket, op: number, d: unknown) =>
    ws.send(JSON.stringify({ op, d }))
  const emit = (eventType: string, eventData: Record<string, unknown>) => {
    for (const ws of server.clients)
      send(ws, OP.Event, { eventType, eventData })
  }
  const outputState = (active: boolean) =>
    active ? 'OBS_WEBSOCKET_OUTPUT_STARTED' : 'OBS_WEBSOCKET_OUTPUT_STOPPED'

  const answer = (type: string, data: Record<string, unknown>) => {
    switch (type) {
      case 'GetCurrentProgramScene':
        return { sceneName: scene, currentProgramSceneName: scene }
      case 'SetCurrentProgramScene':
        scene = String(data.sceneName)
        return {}
      case 'GetSceneList':
        return {
          currentProgramSceneName: scene,
          scenes: [...items.keys()]
            .filter((name) => !groups.has(name))
            .map((sceneName) => ({ sceneName })),
        }
      case 'GetInputList':
        return {
          inputs: [...inputs.values()].map(({ inputName, inputKind }) => ({
            inputName,
            inputKind,
          })),
        }
      case 'CreateInput': {
        const inputName = String(data.inputName)
        inputs.set(inputName, {
          inputName,
          inputKind: String(data.inputKind),
          inputSettings: (data.inputSettings ?? {}) as Record<string, unknown>,
          muted: false,
        })
        addItem(String(data.sceneName), inputName)
        return {}
      }
      case 'RemoveInput': {
        const inputName = String(data.inputName)
        inputs.delete(inputName)
        for (const [name, sources] of items) {
          items.set(
            name,
            sources.filter((item) => item.sourceName !== inputName),
          )
        }
        return {}
      }
      case 'GetInputSettings':
        return {
          inputSettings: inputs.get(String(data.inputName))?.inputSettings,
        }
      case 'SetInputSettings': {
        const input = inputs.get(String(data.inputName))
        if (input) {
          input.inputSettings = {
            ...input.inputSettings,
            ...(data.inputSettings as Record<string, unknown>),
          }
        }
        return {}
      }
      case 'GetInputMute':
        return { inputMuted: inputs.get(String(data.inputName))?.muted }
      case 'SetInputMute': {
        const input = inputs.get(String(data.inputName))
        if (input) input.muted = data.inputMuted === true
        return {}
      }
      case 'GetInputAudioSyncOffset':
        return { inputAudioSyncOffset: 0 }
      case 'GetSceneItemList':
      case 'GetGroupSceneItemList':
        return {
          sceneItems: structuredClone(items.get(String(data.sceneName)) ?? []),
        }
      case 'CreateSceneItem':
        addItem(String(data.sceneName), String(data.sourceName))
        return {}
      case 'SetSceneItemEnabled': {
        const item = items
          .get(String(data.sceneName))
          ?.find((i) => i.sceneItemId === data.sceneItemId)
        if (item) item.sceneItemEnabled = data.sceneItemEnabled === true
        return {}
      }
      case 'GetStreamStatus':
        return { outputActive: streaming }
      case 'GetRecordStatus':
        return { outputActive: recording }
      case 'GetVersion':
        return { obsVersion, obsWebSocketVersion: '5.5.0', rpcVersion: 1 }
      case 'GetStreamServiceSettings':
        return structuredClone(streamService)
      case 'SetStreamServiceSettings':
        streamService = {
          streamServiceType: String(data.streamServiceType),
          streamServiceSettings: data.streamServiceSettings as Record<
            string,
            unknown
          >,
        }
        return {}
      default:
        return {}
    }
  }

  server.on('connection', (ws) => {
    send(ws, OP.Hello, {
      obsWebSocketVersion: '5.5.0',
      rpcVersion: 1,
      ...(password && { authentication: ASKED }),
    })
    ws.on('message', (raw) => {
      const { op, d } = JSON.parse(raw.toString()) as {
        op: number
        d: Record<string, unknown>
      }
      if (op === OP.Identify) {
        if (password && d.authentication !== answerTo(password)) {
          ws.close(4009, 'Authentication failed.')
          return
        }
        send(ws, OP.Identified, { negotiatedRpcVersion: 1 })
        return
      }
      if (op !== OP.Request) return
      const type = String(d.requestType)
      const named = d.requestData as Record<string, unknown> | undefined
      requests.push(
        [type, named?.inputName ?? named?.sceneName, named?.sceneItemEnabled]
          .filter((part) => part !== undefined)
          .join(' '),
      )
      const refused = streaming && WHILE_NOT_STREAMING.includes(type)
      const responseData = refused
        ? {}
        : answer(type, (d.requestData ?? {}) as Record<string, unknown>)
      const reply = () =>
        send(ws, OP.RequestResponse, {
          requestType: type,
          requestId: d.requestId,
          requestStatus: refused
            ? { result: false, code: OUTPUT_RUNNING }
            : { result: true, code: 100 },
          responseData,
        })
      if (answerAfterMs > 0) setTimeout(reply, answerAfterMs)
      else reply()
      if (!refused && (type === 'StartStream' || type === 'StopStream')) {
        streaming = type === 'StartStream'
        onStream?.(streaming, streamService)
        send(ws, OP.Event, {
          eventType: 'StreamStateChanged',
          eventIntent: 64,
          eventData: {
            outputActive: streaming,
            outputState: outputState(streaming),
          },
        })
      }
    })
  })

  await new Promise<void>((resolve) => server.once('listening', resolve))
  const { port } = server.address() as AddressInfo
  return {
    port,
    currentScene: () => scene,
    removeScene: (sceneName) => {
      items.delete(sceneName)
      emit('SceneListChanged', {})
    },
    selectScene: (sceneName) => {
      scene = sceneName
      emit('CurrentProgramSceneChanged', { sceneName })
    },
    setStreaming: (active) => {
      streaming = active
      emit('StreamStateChanged', {
        outputActive: false,
        outputState: active
          ? 'OBS_WEBSOCKET_OUTPUT_STARTING'
          : 'OBS_WEBSOCKET_OUTPUT_STOPPING',
      })
      emit('StreamStateChanged', {
        outputActive: active,
        outputState: outputState(active),
      })
    },
    failToConnect: () => {
      for (const state of ['STARTING', 'STOPPED']) {
        emit('StreamStateChanged', {
          outputActive: false,
          outputState: `OBS_WEBSOCKET_OUTPUT_${state}`,
        })
      }
    },
    loseConnection: () => {
      streaming = true
      emit('StreamStateChanged', {
        outputActive: false,
        outputState: 'OBS_WEBSOCKET_OUTPUT_RECONNECTING',
      })
    },
    isStreaming: () => streaming,
    streamService: () => structuredClone(streamService),
    setStreamService: (service) => {
      streamService = structuredClone(service)
    },
    setObsVersion: (version) => {
      obsVersion = version
    },
    inputs: () => structuredClone([...inputs.values()]),
    addInput: (input, inScenes = []) => {
      inputs.set(input.inputName, structuredClone(input))
      for (const name of inScenes) addItem(name, input.inputName)
    },
    addGroup: (group, inScene) => {
      groups.add(group)
      items.set(group, [])
      addItem(inScene, group, true)
    },
    sceneItems: () =>
      Object.fromEntries(
        [...items].map(([name, list]) => [name, list.map((i) => i.sourceName)]),
      ),
    shownIn: (sourceName) =>
      [...items]
        .filter(([, list]) =>
          list.some((i) => i.sourceName === sourceName && i.sceneItemEnabled),
        )
        .map(([name]) => name),
    setShown: (name, sourceName, shown) => {
      for (const item of items.get(name) ?? []) {
        if (item.sourceName === sourceName) item.sceneItemEnabled = shown
      }
    },
    requests: () => [...requests],
    setRecording: (active) => {
      recording = active
      emit('RecordStateChanged', {
        outputActive: active,
        outputState: outputState(active),
      })
    },
    close: () =>
      new Promise((resolve) => {
        for (const client of server.clients) client.terminate()
        server.close(() => resolve())
      }),
  }
}
