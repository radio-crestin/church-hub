# FFmpeg in Church Hub

The livestream's "OBS → Church Hub" and "Camera" sources run FFmpeg 9.1, a
separate program installed next to Church Hub as `church-hub-ffmpeg`. FFmpeg
is free software under the GNU General Public License, version 3
(`LICENSE.txt`); Church Hub only starts it.

Source code:

- FFmpeg 9.1: https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz
- Windows and Linux builds: https://github.com/BtbN/FFmpeg-Builds
  (release `autobuild-2026-11-30-12-45`, `ffmpeg-n9.1-7-gb19b76de55-*-gpl-9.1`),
  with the build recipes and every library's source there.
- macOS builds: https://ffmpeg.martin-riedl.de (release 9.1), build scripts at
  https://git.martin-riedl.de/ffmpeg/build-script.

Pinned with their checksums in `app/apps/server/scripts/ffmpeg-builds.ts`.
