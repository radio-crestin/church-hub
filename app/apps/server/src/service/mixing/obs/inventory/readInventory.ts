import { ifInObs } from './ifInObs'
import {
  AUDIO_KINDS,
  CAMERA_KINDS,
  FEED_KINDS,
  MEDIA_KINDS,
  VIDEO_KINDS,
} from './inputKinds'
import { looksLikeMixer } from './looksLikeMixer'
import { markMixerCandidates } from './markMixerCandidates'
import { mixerWarnings } from './mixerWarnings'
import { readAudioState } from './readAudioState'
import { readCamera } from './readCamera'
import { readSceneUse } from './readSceneUse'
import { type InputSettings, readSettings } from './readSettings'
import { deviceOf, toAudioInput } from './toAudioInput'
import { unusedText } from './useText'
import { OBS_FEED_NAMES } from '../../broadcast/output/obsFeedNames'
import type { ObsRequester } from '../obsRequester'
import { SYNC_SCENE } from '../sync/syncScene'
import type {
  InventoryCamera,
  ObsAudioInput,
  ObsInventory,
  OtherVideo,
  SceneUse,
} from '../types'

interface InputEntry {
  inputName: string
  inputKind: string
  unversionedInputKind?: string
}

const baseKind = (input: InputEntry) =>
  input.unversionedInputKind || input.inputKind.replace(/_v\d+$/, '')

const feedName = (kind: string) =>
  kind === 'ndi_source' ? 'NDI feed' : 'network feed'

/** A media source playing a file (ffmpeg's default) rather than a network stream (RTSP, SRT…). */
function playsLocalFile(kind: string, settings: InputSettings): boolean {
  if (kind === 'ffmpeg_source') return settings.is_local_file !== false
  // VLC: a playlist of files and URLs.
  const playlist = Array.isArray(settings.playlist)
    ? (settings.playlist as { value?: unknown }[])
    : []
  const isUrl = (value: unknown) =>
    /^[a-z][\w+.-]*:\/\//i.test(String(value ?? '')) &&
    !/^file:/i.test(String(value))
  return playlist.length === 0 || playlist.some((item) => !isUrl(item?.value))
}

/**
 * What OBS has: scenes, cameras (video inputs) and audio inputs, with their
 * sync settings and where each is used. OBS only mixes and shows what is
 * active (visible in the program scene, or in a visible group or scene
 * nested in it): an input hidden in every scene is not what the stream
 * carries, even when its name says mixer.
 */
export async function readInventory(obs: ObsRequester): Promise<ObsInventory> {
  const [sceneList, { inputs }, video, stream, record, special] =
    await Promise.all([
      obs.request<{
        currentProgramSceneName: string
        scenes: { sceneName: string; sceneIndex: number }[]
      }>('GetSceneList'),
      obs.request<{ inputs: InputEntry[] }>('GetInputList'),
      obs.request<{
        baseWidth: number
        baseHeight: number
        fpsNumerator: number
        fpsDenominator: number
      }>('GetVideoSettings'),
      obs.request<{ outputActive: boolean }>('GetStreamStatus'),
      obs.request<{ outputActive: boolean }>('GetRecordStatus'),
      obs.request<Record<string, string | null>>('GetSpecialInputs'),
    ])
  // OBS lists scenes bottom-up.
  const scenes = [...sceneList.scenes]
    .sort((a, b) => b.sceneIndex - a.sceneIndex)
    .map((s) => s.sceneName)
    .filter((s) => s !== SYNC_SCENE)
  const programScene = sceneList.currentProgramSceneName
  const globals = new Set(
    Object.values(special).filter((name): name is string => Boolean(name)),
  )
  const [uses, probes] = await Promise.all([
    readSceneUse(obs, scenes, programScene),
    // Every input once: does OBS answer for its audio, and the settings that say what it plays.
    Promise.all(
      inputs.map(async (input) => {
        const kind = baseKind(input)
        const audio = await readAudioState(obs, input.inputName)
        const settings =
          audio || MEDIA_KINDS.has(kind)
            ? await ifInObs(readSettings(obs, input.inputName))
            : {}
        return { input, kind, audio, settings }
      }),
    ),
  ])
  const useOf = (name: string): SceneUse =>
    globals.has(name)
      ? { usedInScenes: [], hiddenInScenes: [], onProgram: true, global: true }
      : (uses.get(name) ?? {
          usedInScenes: [],
          hiddenInScenes: [],
          onProgram: false,
        })

  const cameras: Promise<InventoryCamera | null>[] = []
  const audioInputs: ObsAudioInput[] = []
  const otherVideo: OtherVideo[] = []
  for (const { input, kind, audio, settings } of probes) {
    if (!settings) continue
    const use = useOf(input.inputName)
    const entry = { name: input.inputName, kind: input.inputKind }
    const picture = CAMERA_KINDS.has(kind) || VIDEO_KINDS.has(kind)
    const ours = OBS_FEED_NAMES.has(input.inputName)
    if (audio && (AUDIO_KINDS.has(kind) || !picture || ours)) {
      audioInputs.push(toAudioInput(entry, use, audio, settings, false))
      continue
    }
    // With a picture: its own sound is a mixer candidate only when its device is the mixer.
    const device = deviceOf(settings)
    if (audio && device && looksLikeMixer(device)) {
      audioInputs.push(toAudioInput(entry, use, audio, settings, true))
    }
    if (MEDIA_KINDS.has(kind) && playsLocalFile(kind, settings)) {
      otherVideo.push({
        ...entry,
        ...use,
        note: 'plays a media file: not a camera',
      })
    } else if (FEED_KINDS.has(kind) && use.usedInScenes.length === 0) {
      otherVideo.push({
        ...entry,
        ...use,
        note: `${feedName(kind)} ${unusedText(use, scenes)}: may be an overlay rather than a camera`,
      })
    } else if (CAMERA_KINDS.has(kind)) {
      cameras.push(
        ifInObs(
          readCamera(obs, entry.name, entry.kind).then((camera) => ({
            ...camera,
            ...use,
            ...(FEED_KINDS.has(kind) && { maybeOverlay: true as const }),
            ...(use.usedInScenes.length === 0 && {
              note: `${unusedText(use, scenes)}: not in the default set`,
            }),
          })),
        ),
      )
    } else {
      otherVideo.push({ ...entry, ...use })
    }
  }
  markMixerCandidates(audioInputs)
  return {
    programScene,
    scenes,
    cameras: (await Promise.all(cameras)).filter((camera) => camera !== null),
    audioInputs,
    otherVideo,
    video: {
      width: video.baseWidth,
      height: video.baseHeight,
      fps: Math.round((video.fpsNumerator / video.fpsDenominator) * 100) / 100,
    },
    streaming: stream.outputActive,
    recording: record.outputActive,
    warnings: mixerWarnings(audioInputs, scenes),
  }
}
