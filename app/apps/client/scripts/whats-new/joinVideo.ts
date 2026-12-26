import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Clip } from './filmScene'
import { runTool } from './runTool'
import { CLIP_AT, POSTER_WIDTH, VIDEO_SIZE } from './sizes'

/** One part of the video: a still, or a clip with its caption around it. */
export interface Section {
  id: string
  /** The still, or what stands around the clip (.png). */
  picture: string
  clip?: Clip & { speed: number }
  /** What the voice says over it (.wav). */
  voice: string
}

/** Quiet after a line, before the next section. */
const PAUSE_SECONDS = 0.7

const VIDEO_CODEC =
  '-c:v libx264 -preset slow -crf 22 -pix_fmt yuv420p -r 30'.split(' ')
const AUDIO_CODEC = '-c:a aac -b:a 128k -ar 48000 -ac 2'.split(' ')

const ffmpeg = (...args: string[]) =>
  runTool('ffmpeg', ['-loglevel', 'error', '-y', ...args])

export async function secondsOf(file: string): Promise<number> {
  return Number(
    await runTool('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'csv=p=0',
      file,
    ]),
  )
}

/** As long as its line or its clip, whichever is longer: a clip's last frame waits for the line. */
async function renderSection(section: Section, file: string) {
  const { clip, picture, voice } = section
  const spoken = (await secondsOf(voice)) + PAUSE_SECONDS
  const filmed = clip ? (clip.to - clip.from) / clip.speed : 0
  const length = Math.max(spoken, filmed).toFixed(3)
  // Every voice as loud as the other, and silence to the section's end.
  const sound = 'loudnorm=I=-16:TP=-1.5,aresample=48000,apad'
  const still = ['-loop', '1', '-framerate', '30', '-i', picture]

  if (!clip) {
    return ffmpeg(
      ...[...still, '-i', voice, '-af', sound, '-t', length],
      ...[...VIDEO_CODEC, ...AUDIO_CODEC, file],
    )
  }
  const { width, height } = VIDEO_SIZE
  const picturePlan = [
    `[0]setpts=(PTS-STARTPTS)/${clip.speed},fps=30,tpad=stop_mode=clone:stop_duration=60`,
    `pad=${width}:${height}:${CLIP_AT.x}:${CLIP_AT.y}:color=0x111111[clip];[clip][1]overlay[v]`,
  ].join(',')
  return ffmpeg(
    ...['-ss', clip.from.toFixed(3), '-to', clip.to.toFixed(3)],
    ...['-i', clip.file, ...still, '-i', voice],
    ...['-filter_complex', `${picturePlan};[2]${sound}[a]`],
    ...['-map', '[v]', '-map', '[a]', '-t', length],
    ...[...VIDEO_CODEC, ...AUDIO_CODEC, file],
  )
}

/** Sections rendered at once: each takes a few processors and over 1 GB. */
const AT_ONCE = 3

/** Renders the sections, then joins them, ready to stream. */
export async function joinVideo(
  sections: Section[],
  { workDir, file }: { workDir: string; file: string },
) {
  const parts = sections.map(({ id }) => join(workDir, `part-${id}.mp4`))
  for (let from = 0; from < sections.length; from += AT_ONCE)
    await Promise.all(
      sections
        .slice(from, from + AT_ONCE)
        .map((section, i) => renderSection(section, parts[from + i]!)),
    )
  const list = join(workDir, 'parts.txt')
  writeFileSync(list, parts.map((part) => `file '${part}'\n`).join(''))
  await ffmpeg(
    ...['-f', 'concat', '-safe', '0', '-i', list],
    ...['-c', 'copy', '-movflags', '+faststart', file],
  )
}

/** The clip's last frame, as the picture shown before the video is played. */
export async function savePoster({ file, to }: Clip, poster: string) {
  await ffmpeg(
    ...['-ss', Math.max(0, to - 0.4).toFixed(3), '-i', file],
    ...['-frames:v', '1', '-vf', `scale=${POSTER_WIDTH}:-2`],
    ...['-q:v', '4', poster],
  )
}
