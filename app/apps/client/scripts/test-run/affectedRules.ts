/** A kept unit-test suite: where it runs and how. */
export interface UnitSuite {
  name: string
  cwd: string
  command: string[]
}

export const UNIT_SUITES = {
  serverSync: {
    name: 'server sync merge (bun test)',
    cwd: 'app/apps/server',
    command: ['bun', 'run', 'test'],
  },
  backend: {
    name: 'churchhub-backend (bun test)',
    cwd: 'churchhub-backend',
    command: ['bun', 'test'],
  },
} satisfies Record<string, UnitSuite>

/**
 * What the file names and imports don't say: which specs and kept unit tests
 * cover a changed path. `specs` matches spec file names, `using` what a spec
 * says (a helper it imports, a setting it starts its server with); `smoke`
 * adds the @smoke set, for files every screen runs on.
 */
export interface AffectedRule {
  files: RegExp
  specs?: RegExp
  using?: RegExp
  smoke?: boolean
  unit?: UnitSuite
  /** Adds its specs to those the file's name chooses, which a rule alone would replace. */
  addsToNames?: boolean
}

export const AFFECTED_RULES: AffectedRule[] = [
  // The suite's own setup and the app's shell: every screen runs on them.
  {
    files:
      /^app\/(package\.json|bun\.lock|tsconfig\.json|biome\.json|bunfig\.toml)$|^app\/apps\/client\/(package\.json|vite\.config\.ts|playwright\.config\.ts|index\.html|e2e\/(auth\.setup|global-setup|global-teardown)\.ts|src\/(router|config|publicApp)\.tsx?|src\/routes\/__root\.tsx|src\/provider\/|src\/styles)/,
    smoke: true,
  },
  {
    files:
      /^app\/apps\/server\/(package\.json|src\/(index|middleware)\.ts|src\/(http|middleware)\/)/,
    specs:
      /startup|boot-server|request-origins|api-auth-guards|http-caching|sidecar|route-permissions/,
    smoke: true,
  },
  // Whatever runs beside the slides, and how its saves take turns with them.
  {
    files:
      /^app\/apps\/server\/src\/(service\/heavy-work\/|db\/(checkpoint\/|write(Turns|Soon)\.ts)|(service|db)\/.*Job\.ts$)/,
    specs: /slides-under-heavy-work/,
    addsToNames: true,
  },
  // How a request waits its turn on a busy computer.
  {
    files:
      /^app\/apps\/(server\/src\/(index|utils\/nextTurn|db\/writeTurns|http\/isLongRunningRequest)\.ts|client\/e2e\/helpers\/long-line)/,
    specs: /waiting-requests-come-late/,
    addsToNames: true,
  },
  // The copy of a song the screens show, when the song changes behind them.
  {
    files: /^app\/apps\/server\/src\/service\/presented-song\//,
    specs:
      /song-changed-|cloud-sync\.api|song-updates\.api|live-presentation-sync|song-stage-external-edit|chord-versions/,
  },
  {
    files: /^app\/apps\/server\/src\/websocket\//,
    specs: /socket|live-presentation-sync|presentation-controls/,
    smoke: true,
  },
  {
    files: /^app\/apps\/server\/src\/db\/(migrations|schema)/,
    specs:
      /upgrade-keeps-data|embedded-migrations-stable|sync-upgrade-from-released|seeds-keep-church-edits|fixtures-only-defaults|-migration\.spec/,
    unit: UNIT_SUITES.serverSync,
  },
  {
    files: /^app\/apps\/server\/src\/db\/fixtures\//,
    specs:
      /fixtures-only-defaults|seeds-keep-church-edits|sample-hymns|default-accounts/,
  },
  {
    files: /^app\/apps\/server\/src\/service\/(sync|cloud-media)\//,
    unit: UNIT_SUITES.serverSync,
  },
  // Older and newer versions of the app in one church.
  {
    files:
      /^(app\/apps\/server\/src\/(service\/sync\/|db\/(migrations\/(add-unknown-fields|note-names-known-before)|schema\/sync))|churchhub-backend\/src\/sync\/(requireSyncFormat|parseChanges))/,
    specs: /^(unknown-fields|released-versions-(cloud|drive)|update-to-sync)\./,
    addsToNames: true,
  },
  {
    files: /^app\/apps\/client\/src\/features\/backend-status\//,
    specs: /^(backend-down|update-to-sync)\./,
  },
  // The themes, their photos and videos, and the seasons' moving backgrounds.
  {
    files:
      /^app\/(apps\/(server\/src\/service|client\/src\/features)\/slide-templates\/|apps\/server\/src\/routes\/(slide-templates|theme-backgrounds)\.ts|assets\/moving-backgrounds\/|tauri\/resources\/theme-backgrounds\/)/,
    specs:
      /^(moving-backgrounds|themes|slide-templates|slide-template-handoff|theme-change-reaches-screen)\./,
    addsToNames: true,
  },
  // Two devices' edits of one song or program, joined.
  {
    files:
      /^app\/apps\/(server\/src\/(service\/sync\/(join-edits|mergeLibraries|applyRemoteChanges)|routes\/other-versions)|client\/src\/features\/sync\/other-versions)/,
    specs: /^(joined-edits|phone-without-pc|sync|cloud-sync)\./,
    addsToNames: true,
  },
  // The phone app joined by an invite, with the church computer off and on.
  {
    files:
      /^app\/apps\/(client\/src\/features\/(phone-(join|accounts|start)|app-runtime|public-app)|server\/src\/service\/cloud-bibles)\//,
    specs:
      /^(phone-without-pc|phone-accounts|app-join-by-invite|app-opens-at-once)\./,
    addsToNames: true,
  },
  {
    files:
      /^app\/apps\/server\/(scripts\/(compile|fetch-ffmpeg|smoke|runWindowsPowerShell|windows)|src\/utils\/(port|process))/,
    specs: /sidecar|startup-closes-only-a-leftover/,
  },
  // What a window that makes invitations knows of the Google sign-in, and
  // what an update offers whoever isn't signed in.
  {
    files:
      /^app\/apps\/(client\/src\/features\/(access-links|cloud-devices|after-update|backup\/cloud)|server\/src\/(service\/(after-update|backup\/cloud|sync\/cloud)|routes\/(after-update|cloud-(sync|backup))|http\/tellCloudAccountChange))/,
    specs:
      /^(invitations-know|after-update|administrator-invite|invite-turns-on|lan-access-on|access-links|settings-cloud-page|church-hub-cloud|cloud-(backup|owner)|onboarding)/,
  },
  // What an update shows: its notes, its videos and what release.sh asks for.
  {
    files:
      /^app\/(apps\/client\/(src\/features\/(release-notes|after-update)|scripts\/whats-new)\/|apps\/server\/src\/(service|routes|openapi\/paths)\/whats-new|scripts\/(release\/whatsNew|written-notes-file))/,
    specs: /^(whats-new|after-update|release-notes)/,
  },
  // The player's song on the screens and a MIDI file's audio.
  {
    files: /^app\/apps\/server\/src\/service\/(song-show|midi-audio)\//,
    specs: /song-music|presentation-midi/,
  },
  // Named by their path, never imported: a spec runs them in another process.
  {
    files:
      /^app\/apps\/client\/e2e\/helpers\/(network-adapters|firewall-reading|slow-firewall)/,
    specs: /network-default-address|lan-access-(slow-)?firewall/,
  },
  {
    files: /^app\/scripts\/check-case-collisions/,
    specs: /case-collisions/,
  },
  {
    files:
      /^app\/scripts\/(check-button-tooltips|button-tooltips\/)|^app\/apps\/client\/src\/ui\/tooltip\//,
    specs: /button-tooltips/,
  },
  // A phone's keyboard: the bars it hides and the fields it covers.
  {
    files:
      /^app\/apps\/client\/src\/ui\/layout\/(follow-keyboard|follow-taps|expected-keyboard-height|raises-keyboard|app-layout)/,
    specs:
      /^phone-(keyboard|live-bar)|chat-composer-pinned|song-text-editor-phone/,
  },
  {
    files: /^app\/apps\/client\/src\/i18n\//,
    specs: /i18n-keys-exist/,
  },
  // The way back to the song shown last, in the control room and in Songs.
  {
    files:
      /^app\/apps\/client\/src\/(features\/songs\/(components|hooks)\/(use)?LastSong|routes\/songs\/|features\/presentation\/components\/ControlRoom\.)/,
    specs: /^(last-song-button|reopen-last-page)\./,
    addsToNames: true,
  },
  // How other devices reach this computer, encrypted, and what stays open.
  {
    files:
      /^app\/apps\/server\/src\/(service\/(direct-link|device-sign-ins|stream-screens|access-links)\/|http\/lan-door\/|routes\/(direct-link|auth-moves|auth-login)\.ts|utils\/peerAddress\.ts|websocket\/streamSockets\.ts)|^app\/apps\/client\/src\/features\/(direct-link|remote-access)\//,
    specs:
      /^(lan-door|old-sign-ins|direct-link|pair-by-code|phone-pairing|lan-login|shared-links|remote-access|mixing-page-other-device|mixing-terminals-tunnel|request-origins)\./,
    addsToNames: true,
  },
  // The door and the connection every other device comes through, both ends:
  // whichever spec asks from one, whatever it is named after.
  {
    files:
      /^app\/apps\/server\/src\/(service\/(direct-link\/|remote-access\/|lan-access\/openLanListeners)|http\/lan-door\/|utils\/(peerAddress|testLanListener)\.ts)|^app\/apps\/client\/src\/features\/(direct-link|remote-access)\/(service|tunnel)\//,
    using:
      /\b(lanBaseUrl|LAN_HOST|CHURCH_HUB_TEST_LAN_PORT|TEST_LAN_PORT)\b|helpers\/(paired-phone|signaling-relay|relay-to-service)'/,
    addsToNames: true,
  },
  // What waits for a device that is gone or slow, whoever sends it.
  {
    files:
      /^app\/patches\/werift|^app\/apps\/server\/src\/(service\/(signaling|remote-access|mixing\/monitor\/stream)\/|websocket\/(sendToClient|waitingBytes)\.ts)/,
    specs:
      /^(remote-access|mixing-monitor-(audio|browser)|mixing-terminals-tunnel|shared-screen-live|live-translation-listener)[.-]/,
    addsToNames: true,
  },
  // What a crash leaves behind: kept at boot, forgotten on a normal quit.
  {
    files:
      /^app\/apps\/server\/src\/service\/interrupted-slide|^app\/apps\/server\/src\/utils\/exitWithParent|^app\/apps\/server\/src\/db\/closeDatabaseForExit|^app\/tauri\/src\/server\.rs/,
    specs: /^(after-a-crash|sidecar-exits-with-shell)\./,
    addsToNames: true,
  },
  {
    files: /^app\/apps\/client\/src\/features\/presentation\//,
    specs:
      /preview-matches-projection|song-preview-without-clock|preview-screen-choice|quick-screen-edit|screen-editor|live-presentation-sync|multi-screen|screen-late-socket|screen-settings|slide-line-morph|text-effects|calm-transitions|background-crossfade|marcaje-styles-on-screens/,
  },
  {
    files:
      /^app\/apps\/client\/src\/features\/livestream\/components\/obs-settings\//,
    specs: /mixing-obs-/,
  },
  // Connecting to OBS, with the settings Church Hub changes in OBS itself.
  {
    files:
      /^app\/apps\/server\/src\/service\/livestream\/obs\/(connectObs|this-computer\/)/,
    specs: /obs-connects-by-itself|livestream-permission|mixing-obs-/,
  },
  // Whether it connects at start, and whose the sound in OBS is.
  {
    files:
      /^app\/apps\/server\/src\/(service\/(livestream\/obs\/(index|config|connectObs)|mixing\/(obs\/(owner|sound)|broadcast\/output)\/)|db\/migrations\/connect-obs-at-start)/,
    specs: /second-church-hub-obs|mixing-obs-sound|mixing-broadcast-output/,
    addsToNames: true,
  },
  // What a stream writes into the YouTube video's description.
  {
    files:
      /^app\/apps\/server\/src\/(service\/livestream\/youtube\/|service\/bible\/findPassageByText|db\/migrations\/add-youtube-broadcast-settings)|^app\/apps\/client\/src\/features\/livestream\/components\/youtube-settings\//,
    specs: /^youtube-description/,
    addsToNames: true,
  },
  // Every page is kept by it when the user leaves, and shown again as it was.
  {
    files: /^app\/apps\/client\/src\/features\/kept-pages\//,
    specs:
      /^(kept-pages|instant-pages|back-to-search|reopen-last-page|song-editor|phone-tabs-menu|shortcut-scopes|sidebar-navigation|context-menus)\./,
    smoke: true,
  },
  {
    files:
      /^app\/apps\/client\/src\/features\/(history-navigation|navigation)\/|^app\/apps\/client\/src\/routes\/(songs|bible)\//,
    specs:
      /^(back-to-search|reopen-last-page|phone-top-bar|bible-song-layout|instant-pages)\./,
  },
  // How a phone reaches the church computer: the camera on its QR code, the address typed.
  {
    files: /^app\/apps\/client\/src\/features\/api-url-config\//,
    specs:
      /^(phone-(connect-camera|pairing|start)|app-join-by-invite|settings-hidden-page)\./,
  },
  // The bars around every page.
  {
    files: /^app\/apps\/client\/src\/ui\/(layout|page)\//,
    specs:
      /^(phone-top-bar|phone-tabs-menu|phone-start|bible-song-layout|mobile-songs)\./,
  },
  // What a page opened from the sidebar shows in its first frame.
  {
    files:
      /^app\/apps\/client\/src\/features\/(livestream|church-videos|[^/]+\/loaders)\/|^app\/apps\/client\/src\/routes\/[^/]+\/index\.tsx$|^app\/apps\/client\/src\/i18n\/[^/]+\.ts$/,
    specs: /^instant-pages\./,
    addsToNames: true,
  },
  {
    files: /^app\/apps\/client\/src\/features\/browser-server\//,
    specs: /web-app-|instant-pages|phone-without-pc|app-opens-at-once/,
  },
  { files: /^app\/apps\/landing\//, specs: /landing-/ },
  {
    files: /^app\/(tauri|tauri-plugins)\//,
    specs:
      /tauri-plugins-js-match-rust|desktop-app-name|sidecar-exits-with-shell|macos-data-key-file|phone-app-icon-and-name/,
  },
  {
    files: /^app\/packages\/song-formats\//,
    specs:
      /song-format|song-import|song-export|song-print|chords|slides-pptx|file-drop-import|song-editor\.spec/,
  },
  {
    files:
      /^app\/apps\/(server\/(scripts\/(build-)?cantari-crestine|src\/service\/song-sources\/)|client\/src\/features\/song-discovery\/)/,
    specs: /^(cantari-crestine|song-libraries)/,
  },
  {
    files: /^app\/packages\/permissions\//,
    specs: /permission|role-templates|route-permissions|api-auth-guards/,
  },
  { files: /^app\/packages\/chat-crypto\//, specs: /^chat-crypto|chat-key/ },
  { files: /^app\/packages\/mixer-osc\//, specs: /^mixing-/ },
  // What each mixer is and has, and the WING: every kind of mixer goes through these.
  {
    files:
      /^app\/apps\/server\/src\/service\/mixing\/(family\/|console\/|routing\/(wing\/|readRouting|usbSend))/,
    specs:
      /^mixing-(wing|families-unchanged|moved-while-read|network-drop|reading)/,
  },
  // How agents hear and measure the mixer: on the server and in the audio process.
  {
    files:
      /^app\/apps\/server\/src\/service\/mixing\/(mixAnalysis|hearing|tools\/mixAnalysis)\/|^app\/tauri\/crates\/audio-io\/src\/(practice|null)\.rs/,
    specs:
      /^mixing-(agents-listen|audio-analysis|x32-output-taps|hearing|mix-review)/,
  },
  // The pinned preview on a tablet, and the menus opened from it.
  {
    files:
      /^app\/apps\/client\/src\/(ui\/menu\/|features\/workspace\/(components\/WorkspaceTabs|hooks\/useIsStuck)|features\/presentation\/components\/PhoneStage)/,
    specs: /^chord-versions/,
  },
  {
    files:
      /^app\/apps\/client\/src\/(ui\/page\/|features\/settings\/components\/Settings(Shell|Subpage)|features\/workspace\/components\/WorkspaceTabs)/,
    specs: /sections-fill-space/,
  },
  {
    files:
      /^app\/apps\/client\/src\/(ui\/sidebar\/|features\/(sidebar-config|settings\/search)\/)/,
    specs: /^sidebar-|^mixing-tabs\.|custom-page|whatsapp-opens/,
  },
  // A web page on the screens: the server holds it, the control room works it.
  {
    files:
      /^app\/apps\/(client\/src\/features\/presentation\/web-page|server\/src\/(service|routes)\/web-pages)/,
    specs: /^web-pages\./,
  },
  // What the desktop app does with it, in this system's own web view.
  {
    files:
      /^app\/tauri\/(src\/(web_page\/|page_overlay\.rs)|crates\/web-page-check\/|Cargo\.(toml|lock)$)/,
    specs: /^web-page-(native|volume)\./,
  },
  // The countdown before the service, in presentations that run by themselves.
  {
    files:
      /^app\/apps\/(client\/src\/features\/countdown|server\/src\/(service\/(countdown|schedule-automation)|routes\/countdown))/,
    specs:
      /^(countdown|countdown-devices|start-on-days|presentation-automation)\./,
    addsToNames: true,
  },
  // What Church Hub does by itself: every kind goes through the engine's gate.
  {
    files:
      /^app\/apps\/(client\/src\/(features|routes)\/automations|server\/src\/(service\/automations\/|routes\/automations|openapi\/paths\/automations))/,
    specs:
      /^(automations-|mixing-scene-|presentation-(automation|triggers)\.|obs-scene-automation)/,
  },
  // The presentation page's specs are named after programs, not schedules.
  {
    files:
      /^app\/apps\/client\/src\/hooks\/use(CenterPresentedOnPage|FollowPresentedScroll)/,
    specs: /^(mobile-)?programs?-|^mobile-programs/,
  },
  // And those of its panel beside the songs and the Bible, after either.
  {
    files: /^app\/apps\/client\/src\/features\/schedules\//,
    specs: /^(mobile-)?programs?-|^mobile-programs|-to-program\./,
    using: /schedule-songs-panel/,
    addsToNames: true,
  },
  // The sections beside a page's main one, opened by specs of any name.
  {
    files: /^app\/apps\/client\/src\/features\/workspace\//,
    using: /workspace-(panel|section)-/,
    addsToNames: true,
  },
  {
    files:
      /^app\/apps\/client\/src\/features\/(bible|songs)\/components\/\w*BookmarksPanel/,
    using: /bookmarks-(list|panel|add-all)/,
    addsToNames: true,
  },
  {
    files:
      /^(app\/apps\/server\/src\/(service\/(church-videos|s3-storage|livestream\/hls)\/|routes\/church-videos)|churchhub-backend\/src\/(churchVideos\/|routes\/churchVideos)|app\/apps\/client\/(src\/publicApp\.tsx|deploy\/))/,
    specs: /church-videos|hls-/,
  },
  // Sent from the sidebar's button, through the app's server.
  {
    files:
      /^app\/apps\/(client\/src\/(features\/feedback\/|ui\/sidebar\/sidebar-feedback)|server\/src\/(routes\/feedback|service\/feedback\/))/,
    specs: /^feedback\.|api-auth-guards/,
  },
  { files: /^churchhub-backend\//, unit: UNIT_SUITES.backend },
  {
    files: /^churchhub-backend\/src\/(signal|live|legacy-relay)\//,
    specs: /signal|webrtc|live-mesh|shared-screen|relay|remote-access/,
  },
  {
    files: /^churchhub-backend\/src\/(node\/)?releases\//,
    specs: /releases-from-hub|cantari-crestine/,
  },
  {
    files: /^churchhub-backend\/src\/(accounts|sync|backup|admin|cdn)\//,
    specs: /cloud|sync|web-accounts|super-admin-web|account-deletion/,
  },
  {
    files:
      /^package\.json$|^app\/apps\/client\/scripts\/(test-run\/|full-run\/|e2e-shard|test-affected|test-full|test-smoke|ensure-client-build)/,
    specs: /test-affected|full-run|e2e-shard/,
  },
  {
    files:
      /^(scripts\/release|docs\/release-notes|app\/scripts\/(generate-changelog|release\/(requireTested|testedEverywhere))|\.github\/(workflows\/(build-release|guard-latest|test|test-os)\.yml|actions\/))/,
    specs:
      /release-notes-written|generate-changelog|tested-everywhere|untested-never-offered/,
  },
  {
    files: /^\.github\/(workflows|actions|scripts)\//,
    specs: /ci-time-limits/,
    addsToNames: true,
  },
  {
    files:
      /^(\.github\/actions\/audio-programs\/|app\/apps\/server\/scripts\/take-audio-programs)/,
    specs: /audio-programs-handover/,
    addsToNames: true,
  },
  // The one Bun the app is tested and built with, wherever it is named.
  {
    files:
      /^(app\/)?package\.json$|\/deploy\/Dockerfile|^app\/scripts\/(requireProjectBun|full-tests|release-tests|release\/buildMacosSigned)|^app\/apps\/server\/scripts\/compile/,
    specs: /^bun-version/,
    addsToNames: true,
  },
]

/** Changes that need no test run when nothing else claims them: docs, agent and CI settings. */
export const NO_TESTS_NEEDED =
  /\.md$|^docs\/|^\.claude\/|^\.github\/|^superfactory\.yaml$|^skills-lock\.json$|(^|\/)\.gitignore$/
