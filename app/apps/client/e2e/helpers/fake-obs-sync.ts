import { execFile } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { type WebSocket, WebSocketServer } from 'ws'

import { TEST_FFMPEG } from './test-ffmpeg'

/**
 * A stand-in OBS Studio for the camera sync (obs-websocket v5, no password).
 * Like OBS it answers 604 to audio requests for an input without audio and
 * lists scene items with their eye. Its cameras have a fixed latency; a
 * recording is a real clip made with FFmpeg, where each camera's tile
 * flashes that latency (plus its Render Delay) after the mixer's beeps (plus
 * the audio's sync offset), so the server's whole analysis runs on it.
 */
export interface FakeObsSync {
  port: number
  inputs: FakeInput[]
  scenes: Map<string, FakeSceneItem[]>
  program: () => string
  /** Puts a scene on program by hand. */
  show: (scene: string) => void
  setStreaming: (active: boolean) => void
  /** How far OBS played each media source since it opened it, in ms (GetMediaInputStatus). */
  setMediaCursor: (cursor: () => number | null) => void
  /** Its answer to where it plays is read this much later, as by a Church Hub that is busy starting. */
  setCursorLate: (ms: number) => void
  /** How long it says it has been running, to a client that connects from now on. */
  setUpMs: (ms: number) => void
  /** Tells its clients that this input was made just now, by hand. */
  tellMade: (inputName: string) => void
  /** The room's sounds the stream heard, each time they changed: a microphone, the mixer, Church Hub's mix once it plays. */
  heard: { at: number; names: string[] }[]
  /** The computer's sound devices, as OBS offers them to an input. */
  devices: { itemName: string; itemValue: string; itemEnabled: boolean }[]
  /** Every request, in order. */
  requests: { requestType: string; requestData: Record<string, unknown> }[]
  /** Whether it records now. */
  recording: () => boolean
  /** Cuts every client off, as OBS going away would; it keeps listening, recording and its scenes. */
  dropClients: () => void
  /** The inputs as OBS last wrote them to disk: how it would come back from a crash. */
  saved: () => FakeInput[]
  close: () => Promise<void>
}

interface FakeFilter {
  filterName: string
  filterKind: string
  filterSettings: Record<string, unknown>
  filterEnabled: boolean
}

export interface FakeInput {
  inputName: string
  inputKind: string
  settings: Record<string, unknown>
  muted: boolean
  syncOffsetMs: number
  /** The offset the sound really plays at: OBS leaves it where it is when the setting leaves 0, until the next change. */
  playsAtMs?: number
  filters: FakeFilter[]
  audio: boolean
  /** Cameras: how late their picture reaches OBS. */
  latencyMs?: number
  /** The mixer's audio: the beeps are on it. */
  mixer?: boolean
  /** Its device didn't open: no sound comes in, not even silence. */
  unplugged?: boolean
  /** The mixer's audio through Church Hub: how much later than the straight one. */
  laterMs?: number
}

interface FakeSceneItem {
  sceneItemId: number
  sourceName: string
  enabled: boolean
}

/** The pattern the server plays (service/mixing/obs/sync/syncPattern.ts). */
export const PATTERN = {
  beepHz: 1000,
  beepMs: 50,
  flashMs: 100,
  offsetsMs: [0, 1035, 2127, 3025, 4217, 5105, 6014, 7320],
  countdownMs: 3000,
}
/** From the first round's start to the second one's, when the test has a second sound. */
const ROUND_MS = 10_000
const TILE_W = 320
const TILE_H = 180
const FPS = 30
const OP = {
  Hello: 0,
  Identify: 1,
  Identified: 2,
  Reidentify: 3,
  Event: 5,
  Request: 6,
  RequestResponse: 7,
  RequestBatch: 8,
  RequestBatchResponse: 9,
}

/** The event subscription for InputVolumeMeters. */
const LEVELS = 1 << 16

class ObsError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message)
  }
}

const camera = (
  inputName: string,
  inputKind: string,
  latencyMs: number,
): FakeInput => ({
  inputName,
  inputKind,
  settings: {},
  muted: false,
  syncOffsetMs: 0,
  filters: [],
  audio: false,
  latencyMs,
})

const sound = (
  inputName: string,
  inputKind: string,
  device: string,
  mixer = false,
): FakeInput => ({
  inputName,
  inputKind,
  settings: { device_id: device },
  muted: false,
  syncOffsetMs: 0,
  filters: [],
  audio: true,
  mixer,
})

/** Two cameras 120 and 100 ms late, an NDI feed 210 ms late, the mixer's USB audio, a mic and the desktop audio. */
function demoInputs(): FakeInput[] {
  return [
    camera('Stage wide', 'av_capture_input_v2', 120),
    camera('Close-up', 'av_capture_input_v2', 100),
    camera('Phone (NDI)', 'ndi_source', 210),
    sound(
      'Mixer (X32 USB)',
      'coreaudio_input_capture',
      'AppleUSBAudioEngine:Behringer:X-USB:1',
      true,
    ),
    sound('Mic/Aux', 'coreaudio_input_capture', 'BuiltInMicrophoneDevice'),
    sound('Desktop Audio', 'sck_audio_capture', 'default'),
  ]
}

const renderDelayMs = (input: FakeInput) =>
  input.filters
    .filter((f) => f.filterKind === 'gpu_delay' && f.filterEnabled)
    .reduce((sum, f) => sum + Number(f.filterSettings.delay_ms ?? 0), 0)

/** Starts the stand-in: scenes Live (every camera and the mixer, on program) and Intro (the wide camera and the mixer). */
export async function startFakeObsSync(): Promise<FakeObsSync> {
  const recordingDir = mkdtempSync(join(tmpdir(), 'church-hub-fake-obs-'))
  const inputs = demoInputs()
  let nextItemId = 1
  const item = (sourceName: string): FakeSceneItem => ({
    sceneItemId: nextItemId++,
    sourceName,
    enabled: true,
  })
  /**
   * Inputs removed that OBS still holds: it takes one out of the scene on screen at once, out of another only as that one
   * is shown, and until none has it any more it is known by its name but goes into no scene (OBS 30 and 32).
   */
  const removed = new Set<string>()
  const scenes = new Map<string, FakeSceneItem[]>([
    [
      'Live',
      ['Stage wide', 'Close-up', 'Phone (NDI)', 'Mixer (X32 USB)'].map(item),
    ],
    ['Intro', ['Stage wide', 'Mixer (X32 USB)'].map(item)],
  ])
  const globalAudio: Record<string, string> = {
    desktop1: 'Desktop Audio',
    mic1: 'Mic/Aux',
  }
  let program = 'Live'
  let streaming = false
  let recordingSince: number | null = null
  /** The mixer inputs OBS mixed when the recording began. */
  let heardFirst: FakeInput[] = []
  const heardNow = () => inputs.filter((i) => i.mixer && !i.muted)
  let mediaCursor: () => number | null = () => null
  let cursorLateMs = 0
  let upMs = 0
  const requests: FakeObsSync['requests'] = []
  const devices: FakeObsSync['devices'] = []
  const isActive = ({ inputName }: FakeInput) =>
    Object.values(globalAudio).includes(inputName) ||
    (scenes.get(program) ?? []).some(
      (i) => i.sourceName === inputName && i.enabled,
    )
  const heard: FakeObsSync['heard'] = []
  const noteHeard = () => {
    const names = inputs
      .filter(
        (i) =>
          i.audio &&
          !i.muted &&
          isActive(i) &&
          (i.inputKind.endsWith('input_capture') ||
            (i.inputKind === 'ffmpeg_source' && mediaCursor() !== null)),
      )
      .map((i) => i.inputName)
      .sort()
    if (heard.at(-1)?.names.join() !== names.join()) {
      heard.push({ at: Date.now(), names })
    }
  }

  const server = new WebSocketServer({
    host: '127.0.0.1',
    port: 0,
    handleProtocols: () => 'obswebsocket.json',
  })
  const send = (ws: WebSocket, op: number, d: unknown) =>
    ws.send(JSON.stringify({ op, d }))
  const emit = (eventType: string, eventData: Record<string, unknown>) => {
    setTimeout(() => {
      for (const ws of server.clients)
        send(ws, OP.Event, { eventType, eventData })
    }, 50)
  }
  const input = (data: Record<string, unknown>) => {
    const name = data.inputName ?? data.sourceName
    const found = inputs.find((i) => i.inputName === name)
    if (!found)
      throw new ObsError(
        600,
        `No source was found by the name of \`${String(name)}\`.`,
      )
    return found
  }
  const scene = (name: unknown) => {
    const found = scenes.get(String(name))
    if (!found)
      throw new ObsError(
        600,
        `No scene was found by the name of \`${String(name)}\`.`,
      )
    return found
  }
  const filter = (data: Record<string, unknown>) => {
    const found = input(data).filters.find(
      (f) => f.filterName === data.filterName,
    )
    if (!found) throw new ObsError(600, 'No filter')
    return found
  }

  /** The clip OBS would have recorded of the program scene while the flash screen ran. */
  async function renderClip(seconds: number): Promise<string> {
    mkdirSync(recordingDir, { recursive: true })
    const file = join(
      recordingDir,
      `${new Date().toISOString().replace(/[:.]/g, '-')}.mkv`,
    )
    const heardLast = heardNow()
    // Another sound than at the start: the flash screen changed it between two rounds.
    const twoRounds = heardLast.some((i) => !heardFirst.includes(i))
    const rounds = twoRounds ? [heardFirst, heardLast] : [heardFirst]
    const duration = Math.max(
      seconds,
      PATTERN.countdownMs / 1000 + (twoRounds ? ROUND_MS / 1000 + 9 : 9),
    )
    const firstBeep = PATTERN.countdownMs / 1000 + 0.4
    const roundBeeps = rounds.map((_, round) =>
      PATTERN.offsetsMs.map((ms) => firstBeep + (round * ROUND_MS + ms) / 1000),
    )
    const beeps = roundBeeps.flat()
    const heardBeeps = rounds.flatMap((heard, round) =>
      heard.flatMap((sound) =>
        (roundBeeps[round] ?? []).map(
          (t) => t + ((sound.laterMs ?? 0) + (sound.playsAtMs ?? 0)) / 1000,
        ),
      ),
    )
    const windows = (starts: number[], length: number) =>
      starts
        .map((t) => `between(t,${t.toFixed(4)},${(t + length).toFixed(4)})`)
        .join('+')
    const cameras = scene(program)
      .filter((i) => i.enabled)
      .map((i) => inputs.find((x) => x.inputName === i.sourceName))
      .filter((i): i is FakeInput => i?.latencyMs !== undefined)
    const cols = Math.max(1, Math.ceil(Math.sqrt(cameras.length)))
    const rows = Math.max(1, Math.ceil(cameras.length / cols))
    const filters: string[] = []
    const tiles: string[] = []
    for (let i = 0; i < cols * rows; i++) {
      const cam = cameras[i]
      const shade = (0x20 + 0x10 * (i % 3)).toString(16).repeat(3)
      filters.push(
        `color=c=0x${shade}:s=${TILE_W}x${TILE_H}:r=${FPS}:d=${duration.toFixed(3)}[base${i}]`,
      )
      if (cam) {
        const late = ((cam.latencyMs ?? 0) + renderDelayMs(cam)) / 1000
        const flashes = windows(
          beeps.map((t) => t + late),
          PATTERN.flashMs / 1000,
        )
        // The flash screen is a small part of each shot; a performer stands beside it.
        filters.push(
          `[base${i}]drawbox=x=${60 + 30 * i}:y=50:w=70:h=110:c=0x8a7a6a:t=fill,` +
            `drawbox=x=${190 - 10 * i}:y=40:w=56:h=96:c=black:t=fill,` +
            `drawbox=x=${190 - 10 * i}:y=40:w=56:h=96:c=white:t=fill:enable='${flashes}'[tile${i}]`,
        )
      } else {
        filters.push(`[base${i}]null[tile${i}]`)
      }
      tiles.push(`[tile${i}]`)
    }
    const layout = Array.from(
      { length: cols * rows },
      (_, i) => `${(i % cols) * TILE_W}_${Math.floor(i / cols) * TILE_H}`,
    ).join('|')
    filters.push(
      cols * rows === 1
        ? `${tiles[0]}null[v]`
        : `${tiles.join('')}xstack=inputs=${cols * rows}:layout=${layout}[v]`,
    )
    const tone = heardBeeps.length
      ? `0.4*sin(2*PI*${PATTERN.beepHz}*t)*(${windows(
          heardBeeps,
          PATTERN.beepMs / 1000,
        )})+`
      : ''
    filters.push(
      `aevalsrc=exprs='${tone}0.004*(random(0)-0.5)':s=48000:d=${duration.toFixed(3)}[a]`,
    )
    await promisify(execFile)(
      TEST_FFMPEG,
      [
        '-v',
        'error',
        '-y',
        '-filter_complex',
        filters.join(';'),
        '-map',
        '[v]',
        '-map',
        '[a]',
        '-c:v',
        'mpeg4',
        '-q:v',
        '4',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        file,
      ],
      { timeout: 60_000 },
    )
    return file
  }

  /** As in OBS: a removed input is listed a moment longer, though OBS no longer knows it. */
  const LEAVES_MS = 200
  const leaving: { input: FakeInput; at: number }[] = []
  /** The scene on screen drops the inputs removed; one that no scene has any more is gone. */
  function letGo(): void {
    const items = scenes.get(program)
    if (items) {
      scenes.set(
        program,
        items.filter(({ sourceName }) => !removed.has(sourceName)),
      )
    }
    const held = new Set(
      [...scenes.values()].flat().map(({ sourceName }) => sourceName),
    )
    for (const name of [...removed].filter((gone) => !held.has(gone))) {
      removed.delete(name)
      const gone = inputs.find((i) => i.inputName === name)
      if (!gone) continue
      inputs.splice(inputs.indexOf(gone), 1)
      leaving.push({ input: gone, at: Date.now() })
    }
  }

  let saved = structuredClone(inputs)
  /** As OBS does: when a scene, a source or their order changes, not when a sound or a filter does. */
  const SAVES = new Set([
    'CreateScene',
    'RemoveScene',
    'CreateSceneItem',
    'CreateInput',
    'RemoveInput',
    'SetCurrentProgramScene',
    'SetSceneItemIndex',
  ])

  async function answer(
    type: string,
    data: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    switch (type) {
      case 'GetVersion':
        return {
          obsVersion: '32.0.0 (e2e)',
          obsWebSocketVersion: '5.6.0',
          rpcVersion: 1,
        }
      case 'GetStats':
        return { renderTotalFrames: (upMs / 1000) * FPS }
      case 'GetVideoSettings':
        return {
          baseWidth: 1920,
          baseHeight: 1080,
          outputWidth: 1920,
          outputHeight: 1080,
          fpsNumerator: FPS,
          fpsDenominator: 1,
        }
      case 'GetSceneList':
        return {
          currentProgramSceneName: program,
          scenes: [...scenes.keys()]
            .reverse()
            .map((sceneName, i) => ({ sceneName, sceneIndex: i })),
        }
      case 'GetCurrentProgramScene':
        return { currentProgramSceneName: program, sceneName: program }
      case 'SetCurrentProgramScene':
        scene(data.sceneName)
        program = String(data.sceneName)
        letGo()
        emit('CurrentProgramSceneChanged', { sceneName: program })
        return {}
      case 'CreateScene':
        if (scenes.has(String(data.sceneName)))
          throw new ObsError(601, 'A source already exists by that scene name.')
        scenes.set(String(data.sceneName), [])
        return {}
      case 'RemoveScene':
        scene(data.sceneName)
        scenes.delete(String(data.sceneName))
        return {}
      case 'GetSceneItemList':
        return {
          sceneItems: scene(data.sceneName).map((i, sceneItemIndex) => ({
            sceneItemId: i.sceneItemId,
            sceneItemIndex,
            sourceName: i.sourceName,
            sceneItemEnabled: i.enabled,
            isGroup: null,
          })),
        }
      case 'GetSpecialInputs':
        return Object.fromEntries(
          ['desktop1', 'desktop2', 'mic1', 'mic2', 'mic3', 'mic4'].map((k) => [
            k,
            globalAudio[k] ?? null,
          ]),
        )
      case 'CreateSceneItem': {
        input({ inputName: data.sourceName })
        if (removed.has(String(data.sourceName)))
          throw new ObsError(700, 'Failed to create the scene item.')
        const created = item(String(data.sourceName))
        scene(data.sceneName).push(created)
        return { sceneItemId: created.sceneItemId }
      }
      case 'RemoveSceneItem': {
        const items = scene(data.sceneName)
        const at = items.findIndex((i) => i.sceneItemId === data.sceneItemId)
        if (at < 0) throw new ObsError(600, 'No scene item was found.')
        items.splice(at, 1)
        letGo()
        return {}
      }
      case 'SetSceneItemTransform':
        return {}
      case 'SetSceneItemIndex': {
        const items = scene(data.sceneName)
        const from = items.findIndex((i) => i.sceneItemId === data.sceneItemId)
        if (from < 0) throw new ObsError(600, 'No scene item was found.')
        items.splice(Number(data.sceneItemIndex), 0, ...items.splice(from, 1))
        return {}
      }
      case 'SetSceneItemEnabled': {
        const found = scene(data.sceneName).find(
          (i) => i.sceneItemId === data.sceneItemId,
        )
        if (!found) throw new ObsError(600, 'No scene item was found.')
        found.enabled = data.sceneItemEnabled === true
        return {}
      }
      case 'CreateInput': {
        const inputName = String(data.inputName)
        if (inputs.some((i) => i.inputName === inputName))
          throw new ObsError(601, 'A source already exists by that input name.')
        inputs.push({
          ...sound(inputName, String(data.inputKind), '', true),
          settings: data.inputSettings as Record<string, unknown>,
        })
        const created = {
          ...item(inputName),
          enabled: data.sceneItemEnabled !== false,
        }
        scene(data.sceneName).push(created)
        return { sceneItemId: created.sceneItemId }
      }
      case 'SetInputSettings':
        Object.assign(input(data).settings, data.inputSettings)
        return {}
      case 'GetInputKindList':
        return {
          inputKinds: [
            'coreaudio_input_capture',
            'av_capture_input',
            'ffmpeg_source',
          ],
        }
      case 'GetInputPropertiesListPropertyItems':
        input(data)
        return { propertyItems: devices }
      case 'RemoveInput': {
        removed.add(input(data).inputName)
        letGo()
        return {}
      }
      case 'GetMediaInputStatus':
        input(data)
        return { mediaCursor: mediaCursor() }
      case 'GetInputList': {
        const now = Date.now()
        const listed = [
          ...inputs,
          ...leaving
            .filter(({ at }) => now - at < LEAVES_MS)
            .map(({ input: gone }) => gone)
            .filter((g) => !inputs.some((i) => i.inputName === g.inputName)),
        ]
        return {
          inputs: listed.map((i) => ({
            inputName: i.inputName,
            inputKind: i.inputKind,
            unversionedInputKind: i.inputKind.replace(/_v\d+$/, ''),
          })),
        }
      }
      case 'GetInputSettings':
        return {
          inputSettings: input(data).settings,
          inputKind: input(data).inputKind,
        }
      case 'GetInputDefaultSettings':
        return { defaultInputSettings: { device_id: 'default' } }
      case 'GetInputMute': {
        const found = input(data)
        if (!found.audio)
          throw new ObsError(604, 'The specified input does not support audio.')
        return { inputMuted: found.muted }
      }
      case 'SetInputMute':
        input(data).muted = Boolean(data.inputMuted)
        return {}
      case 'GetInputAudioSyncOffset': {
        const found = input(data)
        if (!found.audio)
          throw new ObsError(604, 'The specified input does not support audio.')
        return { inputAudioSyncOffset: found.syncOffsetMs }
      }
      case 'SetInputAudioSyncOffset': {
        const found = input(data)
        const wanted = Number(data.inputAudioSyncOffset)
        if (found.syncOffsetMs !== 0) found.playsAtMs = wanted
        found.syncOffsetMs = wanted
        return {}
      }
      case 'GetSourceFilterList':
        return {
          filters: input(data).filters.map((f, filterIndex) => ({
            ...f,
            filterIndex,
          })),
        }
      case 'CreateSourceFilter': {
        const found = input(data)
        if (found.filters.some((f) => f.filterName === data.filterName)) {
          throw new ObsError(601, 'A filter already exists by that name.')
        }
        found.filters.push({
          filterName: String(data.filterName),
          filterKind: String(data.filterKind),
          filterSettings: { ...(data.filterSettings as object) },
          filterEnabled: true,
        })
        return {}
      }
      case 'SetSourceFilterSettings':
        Object.assign(filter(data).filterSettings, data.filterSettings)
        return {}
      case 'SetSourceFilterEnabled':
        filter(data).filterEnabled = Boolean(data.filterEnabled)
        return {}
      case 'RemoveSourceFilter': {
        const found = input(data)
        found.filters = found.filters.filter(
          (f) => f.filterName !== data.filterName,
        )
        return {}
      }
      case 'GetStreamStatus':
        return { outputActive: streaming }
      case 'GetRecordStatus':
        return { outputActive: recordingSince !== null }
      case 'StartRecord':
        if (recordingSince !== null)
          throw new ObsError(500, 'Record output is already active.')
        recordingSince = Date.now()
        heardFirst = heardNow()
        emit('RecordStateChanged', {
          outputActive: true,
          outputState: 'OBS_WEBSOCKET_OUTPUT_STARTED',
          outputPath: null,
        })
        return {}
      case 'StopRecord': {
        if (recordingSince === null)
          throw new ObsError(501, 'Record output is not active.')
        const seconds = (Date.now() - recordingSince) / 1000
        recordingSince = null
        const outputPath = await renderClip(seconds)
        emit('RecordStateChanged', {
          outputActive: false,
          outputState: 'OBS_WEBSOCKET_OUTPUT_STOPPED',
          outputPath,
        })
        return { outputPath }
      }
      default:
        return {}
    }
  }

  server.on('connection', (ws) => {
    send(ws, OP.Hello, { obsWebSocketVersion: '5.6.0', rpcVersion: 1 })
    let levels: ReturnType<typeof setInterval> | undefined
    ws.on('close', () => clearInterval(levels))
    ws.on('message', async (raw) => {
      const { op, d } = JSON.parse(raw.toString()) as {
        op: number
        d: Record<string, unknown>
      }
      if (op === OP.Identify) {
        send(ws, OP.Identified, { negotiatedRpcVersion: 1 })
        return
      }
      if (op === OP.Reidentify) {
        clearInterval(levels)
        if (Number(d.eventSubscriptions) & LEVELS) {
          levels = setInterval(() => {
            const active = inputs.filter((i) => i.audio && isActive(i))
            send(ws, OP.Event, {
              eventType: 'InputVolumeMeters',
              eventData: {
                inputs: active.map((i) => ({
                  inputName: i.inputName,
                  inputLevelsMul: i.unplugged ? [] : [[0, 0, 0]],
                })),
              },
            })
          }, 50)
        }
        send(ws, OP.Identified, { negotiatedRpcVersion: 1 })
        return
      }
      if (op === OP.RequestBatch) {
        // OBS works through them by itself, whoever asked is there or not.
        const results = []
        for (const { requestType, requestData = {} } of d.requests as {
          requestType: string
          requestData?: Record<string, unknown>
        }[]) {
          requests.push({ requestType, requestData })
          if (requestType === 'Sleep') {
            await new Promise((r) =>
              setTimeout(r, Number(requestData.sleepMillis)),
            )
          } else {
            await answer(requestType, requestData)
          }
          results.push({
            requestType,
            requestStatus: { result: true, code: 100 },
          })
        }
        send(ws, OP.RequestBatchResponse, { requestId: d.requestId, results })
        return
      }
      if (op !== OP.Request) return
      const requestType = String(d.requestType)
      const requestData = (d.requestData ?? {}) as Record<string, unknown>
      requests.push({ requestType, requestData })
      try {
        const responseData = await answer(requestType, requestData)
        if (SAVES.has(requestType)) saved = structuredClone(inputs)
        noteHeard()
        const reply = () =>
          send(ws, OP.RequestResponse, {
            requestType,
            requestId: d.requestId,
            requestStatus: { result: true, code: 100 },
            responseData,
          })
        if (requestType === 'GetMediaInputStatus' && cursorLateMs) {
          setTimeout(reply, cursorLateMs)
        } else reply()
      } catch (error) {
        send(ws, OP.RequestResponse, {
          requestType,
          requestId: d.requestId,
          requestStatus: {
            result: false,
            code: error instanceof ObsError ? error.code : 500,
            comment: error instanceof Error ? error.message : String(error),
          },
        })
      }
    })
  })
  await new Promise<void>((resolve) =>
    server.once('listening', () => resolve()),
  )

  return {
    port: (server.address() as AddressInfo).port,
    inputs,
    scenes,
    program: () => program,
    show: (scene) => {
      program = scene
      letGo()
      noteHeard()
    },
    setStreaming: (active) => {
      streaming = active
      emit('StreamStateChanged', {
        outputActive: active,
        outputState: `OBS_WEBSOCKET_OUTPUT_${active ? 'STARTED' : 'STOPPED'}`,
      })
    },
    setMediaCursor: (cursor) => {
      mediaCursor = cursor
      noteHeard()
    },
    setCursorLate: (ms) => {
      cursorLateMs = ms
    },
    setUpMs: (ms) => {
      upMs = ms
    },
    tellMade: (inputName) => {
      const { inputKind } = input({ inputName })
      for (const ws of server.clients)
        send(ws, OP.Event, {
          eventType: 'InputCreated',
          eventData: { inputName, inputKind },
        })
    },
    heard,
    devices,
    requests,
    recording: () => recordingSince !== null,
    dropClients: () => {
      for (const ws of server.clients) ws.terminate()
    },
    saved: () => saved,
    close: () =>
      new Promise<void>((resolve) => {
        for (const ws of server.clients) ws.terminate()
        server.close(() => {
          rmSync(recordingDir, { recursive: true, force: true })
          resolve()
        })
      }),
  }
}
