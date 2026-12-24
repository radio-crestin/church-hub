/**
 * OpenAPI 3.1 Specification for Church Hub API
 */

import { responses, securitySchemes } from './components'
import {
  accessLinkPaths,
  analyticsPaths,
  authPaths,
  backgroundMediaPaths,
  backupPaths,
  bibleBookmarksPaths,
  biblePaths,
  bibleTopicsPaths,
  categoriesPaths,
  chatPaths,
  chordVersionPaths,
  cloudBackupPaths,
  conversionPaths,
  databasePaths,
  devicesPaths,
  feedbackPaths,
  healthPaths,
  lanAccessPaths,
  liveEventWebhooks,
  livestreamHlsPaths,
  livestreamObsPaths,
  livestreamSourcePaths,
  livestreamYouTubePaths,
  liveTranslationPaths,
  logsPaths,
  mixingAgentSetupPaths,
  mixingAgentsPaths,
  mixingChangesPaths,
  mixingConsoleSnapshotsPaths,
  mixingEquipmentPaths,
  mixingFollowPaths,
  mixingHostFxPluginsPaths,
  mixingListenPaths,
  mixingLocatorsPaths,
  mixingMeasureTestPaths,
  mixingMetersPaths,
  mixingMixersPaths,
  mixingMomentsPaths,
  mixingMonitorPaths,
  mixingObsSyncPaths,
  mixingPageLocalPaths,
  mixingPaths,
  mixingRecordingTestPaths,
  mixingRoutingPaths,
  mixingScenesPaths,
  mixingSignalPaths,
  mixingTerminalsPaths,
  mixingWatchPaths,
  musicPaths,
  notificationsPaths,
  presentationHighlightsPaths,
  presentationPaths,
  programProposalsPaths,
  proposalsPaths,
  publicPagePaths,
  remoteAccessPaths,
  scheduleItemsPaths,
  schedulesPaths,
  screenLinkPaths,
  screenSharePaths,
  screensPaths,
  secretStorePaths,
  settingsPaths,
  sharedScreenPaths,
  slideTemplatesPaths,
  songBookmarksPaths,
  songGroupsPaths,
  songHistoryPaths,
  songLibraryPaths,
  songLinkPaths,
  songSourcesPaths,
  songsPaths,
  syncOwnerPaths,
  syncPaths,
  usersPaths,
  webhooksPaths,
} from './paths'
import {
  backgroundMediaSchemas,
  bibleSchemas,
  chordVersionSchemas,
  commonSchemas,
  deviceSchemas,
  liveEventSchemas,
  musicSchemas,
  presentationSchemas,
  scheduleSchemas,
  screenSchemas,
  slidesDeckSchemas,
  songHistorySchemas,
  songSchemas,
  songSourceSchemas,
  userSchemas,
  webhookSchemas,
} from './schemas'

export const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'Church Hub API',
    version: '1.0.0',
    description:
      'API for Church Hub application - manage songs, schedules, presentations, and device access.\n\n' +
      'Every API response carries `X-Church-Hub-Database`: a short, stable id of the database that answered. ' +
      'It stays the same across restarts and differs between Church Hub apps (installed app, dev server, review builds). ' +
      'A client that sees it change is talking to another app, whose ids are not the ones it shows.\n\n' +
      "Cross-origin calls: the server answers with CORS only the app's own origins (the desktop and phone webviews " +
      '`tauri://localhost` and `http(s)://tauri.localhost`, pages on this machine, the server itself as the request reached it) ' +
      'and the origins listed in the `trusted_origins` app setting (comma or space separated). Any other `Origin` is refused with 403, ' +
      'and so is a write without `Origin` that the browser marks cross-site, or a form-encoded or text/plain write without ' +
      'one of `X-User-Auth`, `Authorization` or `X-Requested-With`. Clients that are not browsers send no `Origin` and are not affected.',
  },
  servers: [
    {
      url: 'http://localhost:3000',
      description: 'Installed app',
    },
    {
      url: 'http://localhost:3001',
      description: 'Development server (bun dev)',
    },
  ],
  tags: [
    { name: 'Health', description: 'Health check endpoints' },
    { name: 'Settings', description: 'Application and user settings' },
    {
      name: 'Live Translation',
      description: 'The listener link of live translation',
    },
    {
      name: 'Mixing',
      description:
        'The sound console (X32/M32, X Air or the practice mixer) over OSC: its connection, its strips, typed mix changes, the log of every change with undo, the safety limits of automation, and the default mix with its overrides per content, OBS scene and song, which the console follows through the service. WebSocket: `mixing_changed` (`what`: `status`, `strips`, `params`, `changes`, `mixes`, `consoles`, `scenes`, `locators` or `hostfx`: a Host FX slot, its effects, the effects saved with a song, or the engine changed) says when to read it again; the data itself comes only from these routes. `params` (a console knob turned, with the block keys in `targets`) goes only to sockets that sent `{ type: "mixing_subscribe", payload: { on: true } }`: a Mixing page on screen. Moves made on the console itself are logged only while someone watches (`GET /api/mixing/watch`). Meters: a socket sends `{ type: "mixing_meters", payload: { sets: ["levels", "rta", "hostfx"], rtaSource: "ch/13" | null, ticket } }` (the ticket from `POST /api/mixing/meters/ticket`, once per socket; `sets: []` stops) and receives `mixing_meters` (`{ levels: { [strip]: dB | [L, R] }, gr: { [strip]: { gate?, comp? } } }`) and `mixing_rta` (`{ bins: dB[], source }`) up to 20 times a second, only while it watches: the console streams them only while someone does. `hostfx` adds the Host FX slots to `mixing_meters` (`levels` `hostfx:<slot>:in` and `:out`, `gr` `hostfx:<slot>:<effect>`), sent by the audio engine only while someone watches and a slot runs. The set `console` (X Air) adds the console’s other meters as `mixing_meters` frames of their own labels, 10 a second: the sockets `in/01`…`in/16`, `in/aux`, the USB returns `usbin/01`…`usbin/18`, the effects’ `fx/N/in` and `fx/N/out`, the outputs `out/aux/1`…`out/aux/6`, `out/lr`, `out/p16/01`…`out/p16/16`, `out/usb/01`…`out/usb/18`, `out/phones`, the automix gains `automix/01`…`automix/16` and the DCAs `dca/1`…`dca/4`.',
    },
    {
      name: 'Mixing agents',
      description:
        "AI agents in Mixing: the MCP endpoint, and every mixing tool's REST twin (the same function, the same input schema, the same change log and safety rules). The app uses the twins too. WebSocket: `mixing_changed` with `what` `playbooks`, `memory`, `notes`, `analysis`, `map`, `equipment`, `obs_sync` (the OBS camera sync: a test's progress, its profiles, the last apply; sent only to Mixing pages on screen), or `pages` (with the pages' ids in `targets`, sent only to Mixing pages on screen) says when to read them again.",
    },
    {
      name: 'Mixing terminals',
      description:
        'Claude Code, Codex or this computer\'s shell in a PTY on the computer Church Hub runs on, each already connected to the mixing MCP server. Terminals keep running while nobody watches; a viewer attaches over `/ws/terminal` with a ticket. WebSocket: `mixing_changed` with `what: "terminals"` says when to read the list again.',
    },
    { name: 'Database', description: 'Database management and backup' },
    {
      name: 'Backup',
      description: 'Google Drive backup and restore',
    },
    {
      name: 'Sync',
      description: 'Real-time library sync via Google Drive',
    },
    { name: 'Devices', description: 'Device management and authorization' },
    { name: 'Authentication', description: 'Device and user authentication' },
    { name: 'Users', description: 'User accounts and permissions' },
    { name: 'Songs', description: 'Song management' },
    { name: 'Song Slides', description: 'Song slide management' },
    {
      name: 'Song History',
      description: 'Who edited a song and when, with restore',
    },
    {
      name: 'Chord Versions',
      description: "Each user's own chords for a song, and their pick",
    },
    {
      name: 'Song Sources',
      description: 'Where Song discovery imports songs from',
    },
    { name: 'Categories', description: 'Song categories' },
    { name: 'Bible', description: 'Bible translations and verse management' },
    { name: 'Schedules', description: 'Schedule management' },
    {
      name: 'Screens',
      description:
        'Screen configuration and rendering settings. WebSocket: a window showing a screen sends `{ type: "screen_size", payload: { screenId, width, height } }`, the size its page draws at, and `screen_sizes` (`{ [screenId]: { width, height } }`, for `control_room.view`) gives those of the open screens, so a preview draws the same picture.',
    },
    {
      name: 'Remote Access',
      description:
        'Phones reaching this computer from anywhere: a WebRTC tunnel through the signaling relay',
    },
    {
      name: 'Screen Links',
      description:
        "Another device showing one of the church's screens over WebRTC, through the phone or PC that made the link",
    },
    {
      name: 'Access Links',
      description:
        'A link that signs whoever opens it in as one of the users, with their permissions, until deleted: through Church Hub Cloud, or on the church network only',
    },
    {
      name: 'Shared Screens',
      description:
        "A link anyone watches one of the church's screens live with, through the relay (or this PC, for a few)",
    },
    {
      name: 'Screen Share',
      description:
        'Native screen sharing: start/stop, frame ingest, MJPEG stream for the screens',
    },
    {
      name: 'Background Media',
      description: 'Uploaded background images and videos for screens',
    },
    { name: 'Presentation', description: 'Presentation state control' },
    {
      name: 'Music',
      description:
        "The music library, playlists and the audio player's status, for `music.use` (choosing the folders it reads needs `settings.edit`). The player itself is driven over the WebSocket (`/ws`, signed in with the session cookie or `?token=`): `music_play`, `music_pause`, `music_stop`, `music_next`, `music_previous`, `music_seek`, `music_volume`, `music_mute`, `music_play_file`, `music_play_index`, `music_loop`, `music_start_at_zero_volume`, `music_get_state` and the queue's `music_add_to_queue`, `music_remove_from_queue`, `music_clear_queue`, `music_queue_order`, each refused without `music.use` with a `command_refused` message (`{ command, permissions }`; a command no one may send is refused with no permissions, and `ping` is answered for anyone); `music_state` tells every page what plays.",
    },
    { name: 'Conversion', description: 'File format conversion utilities' },
    {
      name: 'Analytics',
      description: 'Anonymous usage data: on/off and the install id',
    },
    { name: 'Logs', description: 'Application logs access' },
    {
      name: 'Livestream',
      description:
        'YouTube broadcasts and the settings they are created with; where the stream comes from (OBS, OBS through Church Hub, a camera)',
    },
    {
      name: 'Bible Topics',
      description:
        'Bible verses by topic (OpenBible.info topical data, CC BY 4.0)',
    },
    {
      name: 'Notifications',
      description: 'The notifications history: song syncs and app updates',
    },
    {
      name: 'Chat',
      description:
        'Messages between the worship team and the control room, kept 30 days on the church computer',
    },
    {
      name: 'Proposals',
      description:
        'The worship team proposes songs, slides and Bible passages to the control room; the operator presents, adds or dismisses them. WebSocket: `proposals_changed` says when to read them again.',
    },
    {
      name: 'Program proposals',
      description:
        'The worship team proposes changes to a program; a worship team lead or an admin approves (applies) or rejects them. WebSocket: `program_proposals_changed` says when to read them again, `schedule_changed` when a program changed.',
    },
    {
      name: 'Secret Store',
      description:
        'Saved passwords, API keys and tokens are sealed with a key kept outside the database',
    },
    {
      name: 'Feedback',
      description:
        "What people send with the sidebar's Feedback button, kept privately on Church Hub's backend",
    },
    {
      name: 'Webhooks',
      description:
        'URLs that receive live events (the stream, what the screens show, OBS) as signed JSON POSTs; the payload is under Webhooks › live-event',
    },
  ],
  paths: {
    ...healthPaths,
    ...logsPaths,
    ...livestreamYouTubePaths,
    ...livestreamHlsPaths,
    ...livestreamSourcePaths,
    ...livestreamObsPaths,
    ...settingsPaths,
    ...databasePaths,
    ...backupPaths,
    ...cloudBackupPaths,
    ...syncPaths,
    ...syncOwnerPaths,
    ...songLibraryPaths,
    ...feedbackPaths,
    ...songLinkPaths,
    ...publicPagePaths,
    ...devicesPaths,
    ...authPaths,
    ...remoteAccessPaths,
    ...lanAccessPaths,
    ...screenLinkPaths,
    ...sharedScreenPaths,
    ...accessLinkPaths,
    ...liveTranslationPaths,
    ...mixingPaths,
    ...mixingChangesPaths,
    ...mixingHostFxPluginsPaths,
    ...mixingMeasureTestPaths,
    ...mixingRecordingTestPaths,
    ...mixingFollowPaths,
    ...mixingListenPaths,
    ...mixingMonitorPaths,
    ...mixingMomentsPaths,
    ...mixingConsoleSnapshotsPaths,
    ...mixingScenesPaths,
    ...mixingMixersPaths,
    ...mixingLocatorsPaths,
    ...mixingWatchPaths,
    ...mixingRoutingPaths,
    ...mixingMetersPaths,
    ...mixingTerminalsPaths,
    ...mixingSignalPaths,
    ...mixingPageLocalPaths,
    ...mixingAgentsPaths,
    ...mixingEquipmentPaths,
    ...mixingObsSyncPaths,
    ...mixingAgentSetupPaths,
    ...usersPaths,
    ...songsPaths,
    ...songGroupsPaths,
    ...songHistoryPaths,
    ...chordVersionPaths,
    ...songSourcesPaths,
    ...songBookmarksPaths,
    ...categoriesPaths,
    ...biblePaths,
    ...bibleBookmarksPaths,
    ...bibleTopicsPaths,
    ...scheduleItemsPaths,
    ...schedulesPaths,
    ...screenSharePaths,
    ...screensPaths,
    ...slideTemplatesPaths,
    ...backgroundMediaPaths,
    ...presentationPaths,
    ...presentationHighlightsPaths,
    ...musicPaths,
    ...conversionPaths,
    ...analyticsPaths,
    ...notificationsPaths,
    ...chatPaths,
    ...proposalsPaths,
    ...programProposalsPaths,
    ...secretStorePaths,
    ...webhooksPaths,
  },
  webhooks: liveEventWebhooks,
  components: {
    securitySchemes,
    schemas: {
      ...commonSchemas,
      ...deviceSchemas,
      ...songSchemas,
      ...songHistorySchemas,
      ...chordVersionSchemas,
      ...songSourceSchemas,
      ...bibleSchemas,
      ...scheduleSchemas,
      ...slidesDeckSchemas,
      ...screenSchemas,
      ...backgroundMediaSchemas,
      ...presentationSchemas,
      ...musicSchemas,
      ...userSchemas,
      ...liveEventSchemas,
      ...webhookSchemas,
    },
    responses,
  },
}
