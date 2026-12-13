# FFmpeg in Church Hub

The livestream's "OBS → Church Hub" and "Camera" sources run FFmpeg 9.1, a
separate program installed next to Church Hub as `church-hub-ffmpeg`. FFmpeg
is free software, built here under the GNU General Public License, version 3
(`LICENSE.txt`, `--enable-gpl --enable-version3`); Church Hub only starts it.
Church Hub ships these builds unchanged, except that on macOS the program is
signed again (ad hoc, for the camera and microphone).

| Computer | Build | Download (sha256) |
|---|---|---|
| macOS, Apple silicon | FFmpeg 9.1 by Martin Riedl, build 1795207104 | https://ffmpeg.martin-riedl.de/download/macos/arm64/1795207104_9.1/ffmpeg.zip (`1f66e9a690a7f1c9e60b012379f8869c11818d1797f45b21dbb2f2564ba61ae1`) |
| macOS, Intel | FFmpeg 9.1 by Martin Riedl, build 1795212433 | https://ffmpeg.martin-riedl.de/download/macos/amd64/1795212433_9.1/ffmpeg.zip (`35b3d82cccc2c1d644d49d15f5e57eb913a08ef68f798042c90eecec62c51f1e`) |
| Windows x64 | BtbN `ffmpeg-n9.1-7-gb19b76de55-win64-gpl-9.1` | https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-11-30-12-45/ffmpeg-n9.1-7-gb19b76de55-win64-gpl-9.1.zip (`9eed0a1d7afe36f2ecb44c03104a545c62ef87cc017f7d862ea18bffe0204a14`) |
| Linux x64 | BtbN `ffmpeg-n9.1-7-gb19b76de55-linux64-gpl-9.1` | https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-11-30-12-45/ffmpeg-n9.1-7-gb19b76de55-linux64-gpl-9.1.tar.xz (`1baa4ab43583a6c9882e7c7e61ed3bf16f8f09254c9a4265d616c30fe1fdf173`) |
| Linux arm64 | BtbN `ffmpeg-n9.1-7-gb19b76de55-linuxarm64-gpl-9.1` | https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-11-30-12-45/ffmpeg-n9.1-7-gb19b76de55-linuxarm64-gpl-9.1.tar.xz (`4d1269102e02fc809d6564c8c914b955e8210c7cda4a0ae6abaa8601a6388c0f`) |

Source code:

- FFmpeg 9.1: https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz
- The Windows and Linux builds' recipes, and every library's source:
  https://github.com/BtbN/FFmpeg-Builds (release `autobuild-2026-11-30-12-45`).
- The macOS builds' scripts: https://git.martin-riedl.de/ffmpeg/build-script
  (builds listed at https://ffmpeg.martin-riedl.de).

The same list, which the build checks every download against, is
`app/apps/server/scripts/ffmpeg-builds.ts`.
