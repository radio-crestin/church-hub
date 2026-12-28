/**
 * The FFmpeg the app bundles (GPL v3), pinned per target: an archive, its
 * sha256 and the executable inside it:
 * - Windows and Linux: FFmpeg 9.0.2, BtbN's GPL builds
 *   (github.com/BtbN/FFmpeg-Builds), a month-end autobuild, which BtbN keeps.
 *   NVENC, Quick Sync, AMF, Media Foundation (Windows), VA-API (Linux),
 *   dshow / v4l2 + PulseAudio. Not a later one while it carries libsrt's
 *   master from 2026-11-10 on: that cuts off every OBS whose libsrt is older
 *   than 1.5.4 (OBS 32's is) after 3 s, waiting for a second key such an OBS
 *   never confirms (github.com/Haivision/srt/pull/3387). The test for an OBS
 *   with an older SRT in stream-source-obs-problems.spec.ts guards it.
 * - macOS: FFmpeg 9.1, Martin Riedl's release builds
 *   (ffmpeg.martin-riedl.de), signed.
 *   VideoToolbox, AVFoundation; a released libsrt, without that change.
 * All have libx264, the tee, hls and flv muxers, SRT (libsrt) and RTMPS.
 * `ffmpeg-static` (npm) was not used: its macOS arm64 build is configured
 * `--enable-nonfree` (not redistributable) and its Linux build has neither
 * VA-API nor NVENC.
 *
 * To update: pick the new archives, put their sha256 here (BtbN lists them
 * in the release's checksums.sha256; Martin Riedl next to each file) and
 * their executable's own (`shasum -a 256` of it, taken out of the checked
 * archive), and keep `tauri/resources/ffmpeg/README.md` in step.
 */
export interface FfmpegBuild {
  url: string
  sha256: string
  /** The executable's path inside the archive. */
  member: string
  /** The executable's own sha256, as the archive holds it. */
  executableSha256: string
}

const BTBN =
  'https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-10-31-12-59'
const BTBN_BUILD = 'ffmpeg-n9.0.2-39-g7adfbe40dc'
const RIEDL = 'https://ffmpeg.martin-riedl.de/download/macos'

/** By the Rust target triple Tauri names external binaries after. */
export const FFMPEG_BUILDS: Record<string, FfmpegBuild> = {
  'aarch64-apple-darwin': {
    url: `${RIEDL}/arm64/1795207104_9.1/ffmpeg.zip`,
    sha256: '1f66e9a690a7f1c9e60b012379f8869c11818d1797f45b21dbb2f2564ba61ae1',
    member: 'ffmpeg',
    executableSha256:
      'bc18dd239c4e699e080f0d92d3707004a160da54e12f8d4946e4145080143d40',
  },
  'x86_64-apple-darwin': {
    url: `${RIEDL}/amd64/1795212433_9.1/ffmpeg.zip`,
    sha256: '35b3d82cccc2c1d644d49d15f5e57eb913a08ef68f798042c90eecec62c51f1e',
    member: 'ffmpeg',
    executableSha256:
      '1d6e304464619a50c36dfc9a6a2f08bc124cef7f7901fa66158b9d5df1da9be2',
  },
  'x86_64-pc-windows-msvc': {
    url: `${BTBN}/${BTBN_BUILD}-win64-gpl-9.0.zip`,
    sha256: '693f3e224bc184b40524a62ca47526cfebaf2504414021b92fe75f677ad868b9',
    member: `${BTBN_BUILD}-win64-gpl-9.0/bin/ffmpeg.exe`,
    executableSha256:
      'c930b63cb1ee8b7e2eaf9c15161160edd5c9acad34f0303b5855c8eb142a7e8d',
  },
  'x86_64-unknown-linux-gnu': {
    url: `${BTBN}/${BTBN_BUILD}-linux64-gpl-9.0.tar.xz`,
    sha256: '73e29a56974ae5a651133a04584c7483b21afe941e17dc91d79814a758b608d3',
    member: `${BTBN_BUILD}-linux64-gpl-9.0/bin/ffmpeg`,
    executableSha256:
      '384742b75419584d065bbf372613f9f7e8ccf22525b421c16a2ee679a78ee748',
  },
  'aarch64-unknown-linux-gnu': {
    url: `${BTBN}/${BTBN_BUILD}-linuxarm64-gpl-9.0.tar.xz`,
    sha256: '6cad88ae5bcec356cfc5d7979a036cc4007128201928a0cf243df3db483276cc',
    member: `${BTBN_BUILD}-linuxarm64-gpl-9.0/bin/ffmpeg`,
    executableSha256:
      '091fe4df4902fedd20f4d5accab14d02947a531d14d789cc7e8f18b0a808e6d1',
  },
}
