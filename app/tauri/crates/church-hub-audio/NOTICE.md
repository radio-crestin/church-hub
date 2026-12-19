# Church Hub audio process: licence

`church-hub-audio` (this crate, with `audio-io`, `room-acoustics`, `church-hub-hostfx` and `plugin-protocol`, which it
is built from) is free software under the GNU General Public License, version 3 or (at your option) any later version:
see `LICENSE`. So is `plugin-host` (`church-hub-plugin-host`), the separate program that runs a Host FX plug-in, built
with `plugin-protocol` too.

Why: the Windows build links Steinberg's ASIO SDK, used under the SDK's GPLv3 licence (Steinberg dual-licenses it:
its proprietary ASIO licence or GPLv3). The audio process is a program of its own, run by Church Hub's server over
stdin/stdout JSON lines, so the licence covers it and the crates it is built from, not the rest of Church Hub.

Source: https://github.com/radio-crestin/church-hub, folder `app/tauri/crates/`. The ASIO SDK itself is fetched from
Steinberg at build time (`app/apps/server/scripts/asioSdk.ts`), never kept in the repository.

ASIO is a trademark of Steinberg Media Technologies GmbH. Church Hub names the host API (as Windows lists the
driver) and shows no ASIO logo.
