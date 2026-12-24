import type { AddressInfo } from 'node:net'
import { type WebSocket, WebSocketServer } from 'ws'

/**
 * A local stand-in for OBS's WebSocket server (protocol v5, no password):
 * it greets, identifies and answers every request, and StartStream /
 * StopStream switch its stream on and off, so a spec can start and stop a
 * livestream without OBS. The other methods play what an operator does in
 * OBS itself, sending the events OBS sends.
 */
export interface MockObs {
  port: number
  close: () => Promise<void>
  /** The operator picks a scene in OBS. */
  selectScene: (sceneName: string) => void
  /** The scene OBS shows now (SetCurrentProgramScene, or the operator's pick). */
  currentScene: () => string
  /** The stream goes live or ends, through OBS's in-between state. */
  setStreaming: (active: boolean) => void
  setRecording: (active: boolean) => void
  /** Where OBS streams to (Settings › Stream), as Church Hub last set it. */
  streamService: () => StreamService
  /** The operator changes OBS's Settings › Stream by hand. */
  setStreamService: (service: StreamService) => void
  /** Plays another OBS version (GetVersion). */
  setObsVersion: (version: string) => void
  /** OBS's inputs now: what Church Hub created, their settings and mute. */
  inputs: () => MockInput[]
  /** The operator adds an input in OBS (a microphone, a browser source). */
  addInput: (input: MockInput) => void
  /** The sources each scene shows. */
  sceneItems: () => Record<string, string[]>
}

export interface MockInput {
  inputName: string
  inputKind: string
  inputSettings: Record<string, unknown>
  muted: boolean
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

export async function startMockObs({
  streaming: streamingAtStart = false,
  onStream,
  scenes = [],
  answerAfterMs = 0,
}: MockObsOptions = {}): Promise<MockObs> {
  const inputs = new Map<string, MockInput>()
  const items = new Map<string, string[]>(scenes.map((name) => [name, []]))
  let streaming = streamingAtStart
  let streamService: StreamService = structuredClone(OBS_YOUTUBE_SERVICE)
  let recording = false
  let scene = 'Live'
  let obsVersion = '31.0.2'
  const server = new WebSocketServer({
    host: '127.0.0.1',
    port: 0,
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
          scenes: [...items.keys()].map((sceneName) => ({ sceneName })),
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
        items.get(String(data.sceneName))?.push(inputName)
        return {}
      }
      case 'RemoveInput': {
        const inputName = String(data.inputName)
        inputs.delete(inputName)
        for (const [name, sources] of items) {
          items.set(
            name,
            sources.filter((source) => source !== inputName),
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
        return {
          sceneItems: (items.get(String(data.sceneName)) ?? []).map(
            (sourceName) => ({ sourceName }),
          ),
        }
      case 'CreateSceneItem':
        items.get(String(data.sceneName))?.push(String(data.sourceName))
        return {}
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
    send(ws, OP.Hello, { obsWebSocketVersion: '5.5.0', rpcVersion: 1 })
    ws.on('message', (raw) => {
      const { op, d } = JSON.parse(raw.toString()) as {
        op: number
        d: Record<string, unknown>
      }
      if (op === OP.Identify) {
        send(ws, OP.Identified, { negotiatedRpcVersion: 1 })
        return
      }
      if (op !== OP.Request) return
      const type = String(d.requestType)
      const responseData = answer(
        type,
        (d.requestData ?? {}) as Record<string, unknown>,
      )
      const reply = () =>
        send(ws, OP.RequestResponse, {
          requestType: type,
          requestId: d.requestId,
          requestStatus: { result: true, code: 100 },
          responseData,
        })
      if (answerAfterMs > 0) setTimeout(reply, answerAfterMs)
      else reply()
      if (type === 'StartStream' || type === 'StopStream') {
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
    streamService: () => structuredClone(streamService),
    setStreamService: (service) => {
      streamService = structuredClone(service)
    },
    setObsVersion: (version) => {
      obsVersion = version
    },
    inputs: () => structuredClone([...inputs.values()]),
    addInput: (input) => {
      inputs.set(input.inputName, structuredClone(input))
    },
    sceneItems: () => Object.fromEntries(structuredClone([...items])),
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
