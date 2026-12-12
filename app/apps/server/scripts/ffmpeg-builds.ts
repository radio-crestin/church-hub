/**
 * The FFmpeg the app bundles (GPL v3), pinned per target: an archive, its
 * sha256 and the executable inside it. FFmpeg 9.1 on every OS:
 * - Windows and Linux: BtbN's GPL builds (github.com/BtbN/FFmpeg-Builds), a
 *   month-end autobuild, which BtbN keeps. NVENC, Quick Sync, AMF, Media
 *   Foundation (Windows), VA-API (Linux), dshow / v4l2 + PulseAudio.
 * - macOS: Martin Riedl's release builds (ffmpeg.martin-riedl.de), signed.
 *   VideoToolbox, AVFoundation.
 * All have libx264, the tee, hls and flv muxers and RTMP with listen mode.
 * `ffmpeg-static` (npm) was not used: its macOS arm64 build is configured
 * `--enable-nonfree` (not redistributable) and its Linux build has neither
 * VA-API nor NVENC.
 *
 * To update: pick the new archives, put their sha256 here (BtbN lists them
 * in the release's checksums.sha256; Martin Riedl next to each file), and
 * keep `tauri/resources/ffmpeg/README.md` in step.
 */
export interface FfmpegBuild {
  url: string
  sha256: string
  /** The executable's path inside the archive. */
  member: string
}

const BTBN =
  'https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-11-30-12-45'
const BTBN_BUILD = 'ffmpeg-n9.1-7-gb19b76de55'
const RIEDL = 'https://ffmpeg.martin-riedl.de/download/macos'

/** By the Rust target triple Tauri names external binaries after. */
export const FFMPEG_BUILDS: Record<string, FfmpegBuild> = {
  'aarch64-apple-darwin': {
    url: `${RIEDL}/arm64/1795207104_9.1/ffmpeg.zip`,
    sha256: '1f66e9a690a7f1c9e60b012379f8869c11818d1797f45b21dbb2f2564ba61ae1',
    member: 'ffmpeg',
  },
  'x86_64-apple-darwin': {
    url: `${RIEDL}/amd64/1795212433_9.1/ffmpeg.zip`,
    sha256: '35b3d82cccc2c1d644d49d15f5e57eb913a08ef68f798042c90eecec62c51f1e',
    member: 'ffmpeg',
  },
  'x86_64-pc-windows-msvc': {
    url: `${BTBN}/${BTBN_BUILD}-win64-gpl-9.1.zip`,
    sha256: '9eed0a1d7afe36f2ecb44c03104a545c62ef87cc017f7d862ea18bffe0204a14',
    member: `${BTBN_BUILD}-win64-gpl-9.1/bin/ffmpeg.exe`,
  },
  'x86_64-unknown-linux-gnu': {
    url: `${BTBN}/${BTBN_BUILD}-linux64-gpl-9.1.tar.xz`,
    sha256: '1baa4ab43583a6c9882e7c7e61ed3bf16f8f09254c9a4265d616c30fe1fdf173',
    member: `${BTBN_BUILD}-linux64-gpl-9.1/bin/ffmpeg`,
  },
  'aarch64-unknown-linux-gnu': {
    url: `${BTBN}/${BTBN_BUILD}-linuxarm64-gpl-9.1.tar.xz`,
    sha256: '4d1269102e02fc809d6564c8c914b955e8210c7cda4a0ae6abaa8601a6388c0f',
    member: `${BTBN_BUILD}-linuxarm64-gpl-9.1/bin/ffmpeg`,
  },
}
