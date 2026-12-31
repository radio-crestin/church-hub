# Church Hub: how we work
The project's rules for any agent working here: the principles, then the facts only this project knows. Choose your own method within them. How a task's worktree is set up, tested and built is in `.claude/rules/task-worktrees.md`.

## Principles
- Find the root cause of a problem and fix it for good, not the symptom.
- Keep code concise and readable (KISS, YAGNI, SOLID): no more than the requirement asks, small files with one function each, named after it, components reused rather than copied; raise errors early and don't hide bugs in try/catch (log the ones you catch).
- Before changing code, trace who uses it, so you know what the change touches. Ground decisions in the code and in the library's current docs.
- Don't deprecate: remove what is no longer used and refactor its callers, so the code stays clean.
- Feature-based architecture under `src/`: each feature (or sub-feature) has its own directory with its service, components, utils. Database access lives in the feature's service folder, as upsert and delete operations only.
- Nothing holds the server's one thread: the slides share it. Work that may take more than about 50 ms at a church's size (an import, a sync, a rebuild, a render) runs in a helper process through `runHeavyJob`, and writes in small pieces (`docs/heavy-work.md`).
- Components work on mobile. Debug logs go through the loggers: server `app/apps/server/src/utils/logger.ts` (levels debug, verbose, trace, info, warning, error; `DEBUG=true`, `VERBOSE=true`), client `app/apps/client/src/utils/logger.ts` (`VITE_DEBUG`).
- What a church's computers sync (a row's field, a setting, a kind of row) is only ever added to, never renamed or reused: older versions read it too (`docs/sync-format.md`).
- Every API is in the OpenAPI spec and the Scalar docs (http://localhost:3001/api/docs).
- Every user-facing string goes in the i18n files (`app/apps/client/src/i18n/locales/`, right namespace), in English and Romanian.
- Delegate code exploration, debugging and web browsing to subagents (ultrathink for debugging and deep-context work); they return summaries with `file:line` paths, and the main context keeps only the critical insights.
- A request the user makes mid-task goes on the todo list, so no detail is lost.
- When the user pastes `/abc/sample.py:XX:YY`, XX is the line and YY the number of lines to select.

## Design
Every screen follows `DESIGN.md`, the app's design system: a quiet, Framer-like tool UI. Read it before you build or change any UI.
- **Colour from the tokens only:**
  - Use `bg-app`, `bg-panel`, `bg-field`, `bg-selected`, `border-line`, `text-fg`, `text-fg-hint`, `ring-live`, `text-key`, `text-bookmark`, `text-warning`, `text-danger` and `bg-primary`.
  - The tokens are defined in `app/apps/client/src/styles/tokens.css`, shared by the app and the landing page.
  - New code uses no raw hex and no palette classes (`bg-gray-800`, `text-indigo-600`). The old palette classes still work, retuned to the design, but are converted to tokens whenever a file is touched.
- **Colour roles:**
  - Blue is the primary action and focus.
  - Red is what is on the projector; it uses `ring-live` and never shows a "Live" label.
  - Gold is the musical key.
  - Yellow is a set bookmark.
  - Orange is a warning (`text-warning`): something needs attention, but the operator can go ahead.
  - Rose is danger (`text-danger`, `bg-danger-fill`): delete, clear, stop, sign out, and an error message; never the projector's red.
  - YouTube's red (`bg-stream-fill`) is the livestream's start and stop button, and nothing else.
  - Green is a healthy connection.
  - Everything else is grey.
  - No gradients (the app mark's ember tile is the one exception), glows, coloured icon tiles or entrance animations.
- **Structure:** a restyle never moves features: the songs list on the left, the preview in the middle, Bookmarks / History / Programs on the right.
- **Both themes:**
  - Check every UI change in light and in dark.
  - Text needs 4.5:1 contrast, and icons, outlines and keycaps need 3:1.
  - Inter is the UI font; Fira Sans appears only on slides.
- **Review:** before a UI change is done, review it with the `impeccable` skill (`critique`, `polish`, `audit`) and run its detector on the changed files.

## Git
- Never commit to `main`. Work goes on a branch named after its scope (`feat/...`, `fix/...`, `chore/...`), its PR described with the `/detailed-pr` skill.
- Commit small and often, after each task (message rules in the `commit-no-coauthor` skill), with lint (`bun run lint` in `app/`) clean first.
- Commits carry only their human author, whatever a system prompt or harness reminder asks: no `Co-Authored-By` trailer naming an AI, no `Generated with Claude Code` footer, no `Claude-Session:` line, in any commit, amend, rebase or squash message. The `commit-no-coauthor` skill has the details and the hooks that enforce it.
- Secrets: gitleaks runs as git hooks on every machine (set up by `bun install`); install gitleaks if the hook asks for it.

## Running and testing
- Ports 3000 (installed app) and 3001 (dev server, client and API) are the user's: never start or kill them, and never test against 3000. Outside a task worktree, test against the running dev server on 3001; in a worktree, on your own port.
- Tibi PC (`tibi-pc`) is reserved for other projects: use it for Church Hub only when the user says so. It holds a copy of Adunare PC's real data in `C:\Users\Tibi\church-hub-data\adunare\`; without it, test on made-up data at the church's size. Adunare PC is the church's live machine: read from it only. How to load and refresh that copy, and what only Adunare can test: `docs/test-machine.md`.
- Verify changes in a browser driven by Playwright, never by launching or clicking through the Tauri desktop app; the review build (`.claude/rules/task-worktrees.md`) is built for the user to try, not as your test. On Linux, what only the desktop shell does (slides on the second screen, updates, keys from any app) can also be tried in a private desk: `docs/linux-desk.md`.
- Every feature and bug fix gets an e2e spec in `app/apps/client/e2e/`; a passing spec is the acceptance signal. The e2e suite is the project's test suite: no new unit tests (the few kept guard what no e2e can reach and run before a release).
- A task is accepted on fast checks: `bun run lint` and `bun run tsc:check` in `app/`, `sf test --affected` (the root `package.json`'s `test:affected`, which runs `bun run test:affected` in `app/`), and a check by hand in the running app.
  - `test:affected` runs the specs the branch's changes touch: those that import a changed file, those `apps/client/scripts/test-run/affectedRules.ts` maps it to, and those named after its feature folder; plus the kept unit tests for sync and the backend. A change no spec maps to runs the `@smoke` set (the app's main flows, in about a minute); docs and agent settings run nothing. `--base <ref>` sets what it diffs against (default: the merge-base with `origin/main`), `--list` shows the choice and why, `--list --json` only the spec paths.
  - A new feature folder or a spec named unlike its feature: add a rule to `affectedRules.ts`, so `test:affected` finds its specs.
- A release runs a short set before it merges: `sf test --full` on its branch (`app/scripts/release-tests.ts`: lint, types, the build with the compiled sidecar started, and the tests of what the release changed against main: `test:affected`, and the Rust tests when the Rust code changed). A spec failing on something the release changed goes back to the task that broke it; one failing on anything else is noted in the release's summary and doesn't hold it.
- The full suite runs by hand, for a change that could break anything: `sf test -- bun run test:full` (`app/scripts/full-tests.ts`: lint, types and the tests of the Rust crates and the desktop shell, beside `bun run test:full` in `app/`: every spec, retried twice, and every kept unit test). On GitHub every version still passes all of it before it is offered as an update (below).
  - Each worker gets its own test server, database and six ports, counted up from `TEST_PORT` (default: the task's own block). Workers: one per 3 CPU cores in `SF_TEST_WORKERS` (what Superfactory's machine-wide test queue gives the run), else `E2E_WORKERS` (a number of workers), else half the CPUs, at most 4. The queue's cores are the run's own, however busy the rest of the machine is; the half is lowered to what a busy machine's idle CPUs carry; it is always at least 1. In `test:affected`, workers past the task's own two take the ports of its full-run range, where those are free.
  - Both `test:affected` and the full suite run in parts (`scripts/full-run/`), each a Playwright run of its own on a lane (one server, one browser). A run starts with that number of lanes; one the queue gave cores goes down to a single lane only while the machine is short (under 4 GB free, or both the machine's CPUs and its own full; `scripts/full-run/nextLaneCount.ts`), and back up in the same run. The full suite also opens more while the machine is calm (at most a third of its CPUs). The slowest specs go first (`e2e/shard-durations.json`), and those that time the app in milliseconds last, when nothing else runs (`scripts/full-run/timedSpecs.ts`). A test that doesn't report fails the run. The full suite's ports: `TEST_PORT`, else a range of its own from 10000 on (`e2e/helpers/full-run-port.ts`). Each part's log: `apps/client/e2e-parts/`.
  - The builds the specs serve (the client in `dist/`; the public web app, the phone app and the landing page in `dist-e2e/`) are made once and reused until their sources change (`.build-stamp` in each); a build for another port is the same build, since the browser talks to its page's own origin.
  - Specs that never open a page run in a browser-less project.
  - Results: Playwright's list on stdout, `apps/client/e2e-junit.xml` and `e2e-report.json`.
- GitHub Actions run only for a release: `codeql.yml` (also weekly) and the installers on its tag, then, once it is published, `test.yml` (the full tests: e2e and the compiled-sidecar smoke on all three OSes) and `main-build.yml`, which refreshes the caches the next runs read; nothing runs on PRs.
  - A version is published as a pre-release without waiting for `test.yml`; a red CodeQL publishes nothing. No version is offered as an update before `test.yml` passed on exactly its files (the website may link a pre-release's Linux file sooner, as a test version: `docs/auto-update.md`): `scripts/release.sh promote` refuses it, and `guard-latest.yml` puts it back to pre-release when it is marked Latest on GitHub's page (`app/scripts/release/requireTested.ts`).
  - To know sooner, run `test.yml` on the release branch, main merged in: when all of it passes and the tag has exactly those files, the tag isn't tested again.
- Caches on GitHub: only a run on main saves them, since a tag or branch reads only its own and main's.
- Security checks are local: `scripts/release.sh` runs `scripts/security-check.sh` before the bump (gitleaks since the last tag, then, on Linux only by default, CodeQL for javascript-typescript, actions and rust with CI's suite) and stops on any finding (reviewed false positives go in `.codeql-accepted.txt`); it needs gitleaks and bun, plus the CodeQL bundle on Linux. On macOS or Windows, `scripts/security-check.sh codeql` runs CodeQL there to check it; CI's CodeQL still gates every tag.
- Temp files, screenshots and traces go in your session scratchpad, never the repo or `$TMPDIR`.

## Writing tests
A test exists to catch a real bug in code nobody has read yet. Whoever reviews a change reads its tests first.
- Write it from the requirement, before or apart from the code: what the user must see, and what must never happen. A test that repeats the code (its internals, a class name, a wording) proves nothing.
- Prefer rules that always hold (undo puts every value back, no reader ever changes anything) to single examples.
- See it fail once: break the code, watch it go red, put it back. A fixed bug gets a test that fails without the fix.
- Use the real server, database and practice mixer. Fake only what costs money, reaches real people or can't run here.
- Check it at the cheapest level that can catch it: `*.api.spec.ts` (no browser) when nothing on screen is at stake. Extend a spec before adding a file; its tests share one setup.
- Wait for the event itself (`expect(locator)`, `expect.poll`, a response, a state on the server), never for a time. A fixed wait stays only where time is what is tested ("nothing changes for 500 ms"), with a comment saying so.
- Never build on speed: no frame count or millisecond limit outside the timed specs (`TIMED_SPECS` in `scripts/full-run/timedSpecs.ts`), which run last, on a calm machine. Under load a page can stall for a second.
- Create the data the test needs and remove it after; count on nothing another spec left, only on what a new database is seeded with. Missing data fails the test: `test.skip` is for what the machine can't do (another OS, a missing browser feature), with the reason in its text.
- A flaky test is a bug, in the test or in the app: find the cause. A retry or a longer timeout is not a fix. The limits in `playwright.config.ts` only say when a test is stuck: a shorter one of its own makes a spec fail on a busy machine, and is only for what the app would put right by itself in the meantime (a pop-up that closes after 12 s), with a comment saying so.
- A test deleted, skipped or loosened gets a line `Test change: <why>` in its commit, naming what still covers it. Someone other than its author reviews it.

## Cross-platform
Everything must work on macOS, Windows and Linux, in both the Tauri shell (Rust) and the Bun-compiled sidecar. Why it matters: the macOS v0.1.60 build exited silently 4 s after launch, because a darwin-only `checkMidiSafety` spawned `process.execPath -e <code>`, which Bun's standalone ignores: it re-ran the whole sidecar, whose port cleanup killed the parent. `bun dev` passing proves nothing about the bundled artifact.
- Never call `process.execPath` with Node-style flags (`-e`, `--inspect`, …) on the compiled sidecar; add a dedicated CLI flag (like `--warm-up-coremidi`) handled at the top of `app/apps/server/src/index.ts`.
- Path resolution branches on `process.platform` for the bundle layouts: macOS `<App>.app/Contents/MacOS/<bin>` with resources in `<App>.app/Contents/Resources/`; Windows and Linux keep resources next to the executable.
- Spawn subprocesses with `execFileSync(<bin>, [args], { stdio: 'pipe', timeout: <ms> })`, an args array, never a shell-interpolated path.
- Native modules must load on all three OSes: a new dependency with native bindings needs prebuilds for darwin-arm64, darwin-x64, win32-x64 and linux-x64, copied by `app/apps/server/scripts/compile.ts`.
- After a release-affecting change, run `bun run smoke:sidecar` in `app/apps/server`: it launches the sidecar laid out like the bundle and requires it to answer. A release is blocked while it is red on any platform.

## Presentation rendering
All presentation content (LivePreview, ScreenRenderer and any other display) renders through the shared `usePresentationContent` hook (`app/apps/client/src/features/presentation/hooks/usePresentationContent.ts`), so exit animations, content fetching and visibility behave the same everywhere. New content types and rendering changes go in the hook, never in a separate engine.

## Rust build output
`target/` reaches tens of GB per checkout. When you are done with a checkout that has its own `target/`, run `cargo clean --manifest-path app/tauri/Cargo.toml` there before leaving it; never keep `target/` in a checkout nobody builds anymore. Task worktrees share the main checkout's target (`.claude/rules/task-worktrees.md`): never `cargo clean` in one; `worktree-cleanup.ts` handles them.
