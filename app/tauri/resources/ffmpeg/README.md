# FFmpeg in Church Hub

The livestream's "OBS → Church Hub" and "Camera" sources run FFmpeg (9.1 on
macOS, 9.0.2 on Windows and Linux), a separate program installed next to
Church Hub as `church-hub-ffmpeg`. FFmpeg is free software, built here under
the GNU General Public License, version 3 (`LICENSE.txt`,
`--enable-gpl --enable-version3`); Church Hub only starts it. Church Hub ships
these builds unchanged, except that on macOS the program is signed again (ad
hoc, for the camera and microphone).

| Computer | Build | Download (sha256) |
|---|---|---|
| macOS, Apple silicon | FFmpeg 9.1 by Martin Riedl, build 1795207104 | https://ffmpeg.martin-riedl.de/download/macos/arm64/1795207104_9.1/ffmpeg.zip (`1f66e9a690a7f1c9e60b012379f8869c11818d1797f45b21dbb2f2564ba61ae1`) |
| macOS, Intel | FFmpeg 9.1 by Martin Riedl, build 1795212433 | https://ffmpeg.martin-riedl.de/download/macos/amd64/1795212433_9.1/ffmpeg.zip (`35b3d82cccc2c1d644d49d15f5e57eb913a08ef68f798042c90eecec62c51f1e`) |
| Windows x64 | BtbN `ffmpeg-n9.0.2-39-g7adfbe40dc-win64-gpl-9.0` | https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-10-31-12-59/ffmpeg-n9.0.2-39-g7adfbe40dc-win64-gpl-9.0.zip (`693f3e224bc184b40524a62ca47526cfebaf2504414021b92fe75f677ad868b9`) |
| Linux x64 | BtbN `ffmpeg-n9.0.2-39-g7adfbe40dc-linux64-gpl-9.0` | https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-10-31-12-59/ffmpeg-n9.0.2-39-g7adfbe40dc-linux64-gpl-9.0.tar.xz (`73e29a56974ae5a651133a04584c7483b21afe941e17dc91d79814a758b608d3`) |
| Linux arm64 | BtbN `ffmpeg-n9.0.2-39-g7adfbe40dc-linuxarm64-gpl-9.0` | https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-10-31-12-59/ffmpeg-n9.0.2-39-g7adfbe40dc-linuxarm64-gpl-9.0.tar.xz (`6cad88ae5bcec356cfc5d7979a036cc4007128201928a0cf243df3db483276cc`) |

Source code:

- FFmpeg: https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz and
  https://ffmpeg.org/releases/ffmpeg-9.0.2.tar.xz
- The Windows and Linux builds' recipes, and every library's source:
  https://github.com/BtbN/FFmpeg-Builds (release `autobuild-2026-10-31-12-59`).
- The macOS builds' scripts: https://git.martin-riedl.de/ffmpeg/build-script
  (builds listed at https://ffmpeg.martin-riedl.de).

The same list, which the build checks every download against, is
`app/apps/server/scripts/ffmpeg-builds.ts`.
