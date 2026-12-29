# Development

How to run Church Hub from source, check a change and build the app. How the project works (branches, tests, design rules) is in the root `CLAUDE.md` and `DESIGN.md`.

## Stack

| Part | Built with |
|---|---|
| Client | React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Router |
| Server | Bun, SQLite with Drizzle ORM, WebSocket, OpenAPI 3.1 |
| Desktop shell | Tauri 2 (Rust); the server runs beside it as a compiled Bun sidecar |
| Integrations | YouTube, OBS WebSocket, MIDI, Behringer X32 / X Air / WING (OSC) |

## Run it

You need [Bun](https://bun.sh/), [Node.js](https://nodejs.org/) and, for the desktop app, [Rust](https://rustup.rs/).

```bash
git clone https://github.com/radio-crestin/church-hub.git
cd church-hub/app
bun install

bun run dev:web   # the server and the client, in the browser
bun run dev       # the desktop app
```

The dev server runs on port **3001**: the web app at http://localhost:3001 and the API docs at http://localhost:3001/api/docs. The installed app keeps port **3000** (phones and remote screens connect to it), so both can run at once.

## Check a change

From `app/`:

| Command | What it does |
|---|---|
| `bun run lint` | Biome over the apps |
| `bun run tsc:check` | Type-checks the client, the server and the landing page |
| `bun run test:affected` | The e2e specs the branch's changes touch |
| `bun run test:full` | Every spec (the release branch, before a release) |

## Build it

| Command | What it does |
|---|---|
| `bun run build:apps` | Builds the client, compiles the server sidecar and bundles the song libraries |
| `bun run tauri:build` | Builds the desktop app and its installer for this computer |

Releases are built by `.github/workflows/build-release.yml`, which uploads each installer twice: with its version (`church-hub-macos-arm64-v-<x.y.z>.dmg`) and without it (`church-hub-macos-arm64.dmg`), a fixed name. The hub copies them and serves both ([auto-update.md](auto-update.md)): the README links to `https://hub.radiocrestin.ro/cdn/releases/latest/church-hub-macos-arm64.dmg`, which follows the release marked Latest (`scripts/release.sh promote`).

## Logs

| Platform | Folder |
|---|---|
| Windows | `%LOCALAPPDATA%\church-hub\logs` |
| macOS | `~/Library/Application Support/church-hub/logs` |
| Linux | `~/.config/church-hub/logs` |

## The README's screenshots

`app/apps/client/scripts/readme-screenshots.ts` retakes them from a server on a fresh database; its header says how. The landing page takes its own set with the same script (`docs/landing-page.md`).

## Contributing

Fork the repository, make your change on a branch, and open a pull request.
