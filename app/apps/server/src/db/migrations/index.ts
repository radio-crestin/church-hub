import { join } from 'node:path'

import { addAutomations } from './add-automations'
import { addBackupConfig } from './add-backup-config'
import { addBibleTopicTemplates } from './add-bible-topic-templates'
import { addBibleTopics } from './add-bible-topics'
import { addCategoryHiddenFlag } from './add-category-hidden-flag'
import { addChatCloudLog } from './add-chat-cloud-log'
import { addChatMessages } from './add-chat-messages'
import { addChatProposalCards } from './add-chat-proposal-cards'
import { addChatRooms } from './add-chat-rooms'
import { addChatSenderDevice } from './add-chat-sender-device'
import { addChordVersions } from './add-chord-versions'
import { addCloseOnEscape } from './add-close-on-escape'
import { addCloudSync } from './add-cloud-sync'
import { addDeviceSignIns } from './add-device-sign-ins'
import { addGalleryMediaNames } from './add-gallery-media-names'
import { addHeavyJobSteps } from './add-heavy-job-steps'
import { addJoinedEdits } from './add-joined-edits'
import { addLastPresentedAt } from './add-last-presented-at'
import { addLivestreamHls } from './add-livestream-hls'
import { addLogsPermissions } from './add-logs-permissions'
import { addMixLayers } from './add-mix-layers'
import { addMixingCaptureSetups } from './add-mixing-capture-setups'
import { addMixingChangeAgent } from './add-mixing-change-agent'
import { addMixingChangeMixer } from './add-mixing-change-mixer'
import { addMixingChangeResetOf } from './add-mixing-change-reset-of'
import { addMixingChangeSession } from './add-mixing-change-session'
import { addMixingChanges } from './add-mixing-changes'
import { addMixingConsoleSetups } from './add-mixing-console-setups'
import { addMixingEquipmentProfiles } from './add-mixing-equipment-profiles'
import { addMixingHostFxSlots } from './add-mixing-hostfx-slots'
import { addMixingListens } from './add-mixing-listens'
import { addMixingLocatorNotes } from './add-mixing-locator-notes'
import { addMixingMemory } from './add-mixing-memory'
import { addMixingMonitorRoutings } from './add-mixing-monitor-routings'
import { addMixingObsSync } from './add-mixing-obs-sync'
import { addMixingPages } from './add-mixing-pages'
import { addMixingPerformers } from './add-mixing-performers'
import { addMixingPlaybookMarks } from './add-mixing-playbook-marks'
import { addMixingPlaybooks } from './add-mixing-playbooks'
import { addMixingProposals } from './add-mixing-proposals'
import { addMixingRecordings } from './add-mixing-recordings'
import { addMixingRingouts } from './add-mixing-ringouts'
import { addMixingRooms } from './add-mixing-rooms'
import { addMixingScenes } from './add-mixing-scenes'
import { addMixingSongHostFx } from './add-mixing-song-hostfx'
import { addMixingSoundNotes } from './add-mixing-sound-notes'
import { addMixingStage } from './add-mixing-stage'
import { addMixingVirtualConfigs } from './add-mixing-virtual-configs'
import { addNotifications } from './add-notifications'
import { addPreviewScreen } from './add-preview-screen'
import { addProgramProposals } from './add-program-proposals'
import { addProposals } from './add-proposals'
import { addRecordingDroppedFrames } from './add-recording-dropped-frames'
import { addRecordingListen } from './add-recording-listen'
import { addScheduleAutomation } from './add-schedule-automation'
import { addScheduleItemConfig } from './add-schedule-item-config'
import { addScheduleItemMidi } from './add-schedule-item-midi'
import { addScheduleItemMidiRepeated } from './add-schedule-item-midi-repeated'
import { addScheduleItemNote } from './add-schedule-item-note'
import { addScheduleItemSung } from './add-schedule-item-sung'
import { addScheduleNesting } from './add-schedule-nesting'
import { addScreenMonitor } from './add-screen-monitor'
import { addScreenMonitorNames } from './add-screen-monitor-names'
import { addScreenOpenOnStartup } from './add-screen-open-on-startup'
import { addScreenShowChords } from './add-screen-show-chords'
import { addSlideTemplates } from './add-slide-templates'
import { addSongBackground } from './add-song-background'
import { addSongBookmarkSung } from './add-song-bookmark-sung'
import { addSongEditHistory } from './add-song-edit-history'
import { addSongGroups } from './add-song-groups'
import { addSongMusicLinks } from './add-song-music-links'
import { addSongSlideNotes } from './add-song-slide-notes'
import { addSongSlideStyleOverrides } from './add-song-slide-style-overrides'
import { addSongSources } from './add-song-sources'
import { addSongVersionsPermissions } from './add-song-versions-permissions'
import { addSongsShown } from './add-songs-shown'
import { addSync } from './add-sync'
import { addUnknownFields } from './add-unknown-fields'
import { addUserAuthFields } from './add-user-auth-fields'
import { addVirtualConfigMixer } from './add-virtual-config-mixer'
import { addWebhooks } from './add-webhooks'
import { addYouTubeBroadcastSettings } from './add-youtube-broadcast-settings'
import { alignFactorySongSlides } from './align-factory-song-slides'
import { allowDuplicateBookmarks } from './allow-duplicate-bookmarks'
import { assignDefaultPageKeys } from './assign-default-page-keys'
import { commaBelowBibleLetters } from './comma-below-bible-letters'
import { connectObsAtStart } from './connect-obs-at-start'
import { convertBibleBookmarkStylesToMarkdown } from './convert-bible-bookmark-styles-to-markdown'
import { dropMixingLocks } from './drop-mixing-locks'
import { dropSongKeyColumn } from './drop-song-key-column'
import { dropSongsTrigramIndex } from './drop-songs-trigram-index'
import { EMBEDDED_MIGRATIONS } from './embedded'
import { enableScreensAlwaysOnTop } from './enable-screens-always-on-top'
import { extractKeylinesFromSlides } from './extract-keylines-from-slides'
import { grantChatToPresenters } from './grant-chat-to-presenters'
import { grantDefaultAccountPermissions } from './grant-default-account-permissions'
import { hearThroughCodexWithoutAKey } from './hear-through-codex-without-a-key'
import { keyRoutingRestoresByOwner } from './key-routing-restores-by-owner'
import { mergeBiblePassagesIntoVerseteTineri } from './merge-bible-passages-into-versete-tineri'
import { migrateMidiDeviceByName } from './migrate-midi-device-by-name'
import { migrateShortcuts } from './migrate-shortcuts'
import { moveAmenBottomRight } from './move-amen-bottom-right'
import { moveChordsToScreens } from './move-chords-to-screens'
import { moveFocusOnlyToKeyScopes } from './move-focus-only-to-key-scopes'
import { moveMixLayersIntoAutomations } from './move-mix-layers-into-automations'
import { moveSceneMutesIntoMixing } from './move-scene-mutes-into-mixing'
import { moveScreenLayoutsIntoTemplates } from './move-screen-layouts-into-templates'
import { noteNamesKnownBefore } from './note-names-known-before'
import { openShippedWhatsAppInApp } from './open-shipped-whatsapp-in-app'
import { rebuildFtsForSingleCharFix } from './rebuild-fts-single-char-fix'
import { recordingErrorsAsPlanText } from './recording-errors-as-plan-text'
import { rememberOldObsSounds } from './remember-old-obs-sounds'
import { removeSeededSecrets } from './remove-seeded-secrets'
import { removeSeededTestSong } from './remove-seeded-test-song'
import { revokeDefaultAccountPermissions } from './revoke-default-account-permissions'
import { runOnce } from './runOnce'
import { seedSystemRoles } from './seed'
import { seedBibleTopics } from './seed-bible-topics'
import { seedBibleTranslations } from './seed-bibles'
import { seedBundledTemplates } from './seed-bundled-templates'
import { seedDefaultAccounts } from './seed-default-accounts'
import { seedSampleMusic } from './seed-music'
import { seedDefaultObsScenes } from './seed-obs-scenes'
import { seedDefaultScreens } from './seed-screens'
import { seedAppSettings } from './seed-settings'
import { seedSongCategories } from './seed-song-categories'
import { seedSongs } from './seed-songs'
import { smoothFactorySlideDissolve } from './smooth-factory-slide-dissolve'
import { songTitleKeyInReferenceColor } from './song-title-key-in-reference-color'
import { stripSongFormattingTags } from './strip-song-formatting-tags'
import { trackSeededDefaults } from './track-seeded-defaults'
import { upgradeFactoryTransitions } from './upgrade-factory-transitions'
import { upgradeStoredPermissions } from './upgrade-permissions'
import type { Database } from 'bun:sqlite'
import { type BootStep, setBootStep } from '../../utils/bootState'
import { reportError } from '../../utils/reportError'
import { createFtsTables } from '../fts'

// Resolve migrations folder relative to this file (only used in dev mode)
const _MIGRATIONS_FOLDER = join(import.meta.dir, '../../../drizzle/migrations')

// Check if running in Tauri production mode
const _IS_TAURI_PRODUCTION = process.env.TAURI_MODE === 'true'

const DEBUG = process.env.DEBUG === 'true'

function log(level: 'debug' | 'info' | 'warning' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: migration logging
  console.log(`[migrations:${level}] ${message}`)
}

export interface MigrationResult {
  ftsRecreated?: boolean
}

/**
 * Runs embedded migrations for production builds
 * Uses the pre-generated SQL from embedded.ts
 */
function runEmbeddedMigrations(rawDb: Database): void {
  log('info', 'Running embedded migrations (production mode)...')

  // Create migrations table if not exists
  rawDb.run(`
    CREATE TABLE IF NOT EXISTS __drizzle_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hash TEXT NOT NULL,
      created_at INTEGER
    )
  `)

  // Get already applied migrations
  const applied = new Set(
    rawDb
      .query<{ hash: string }, []>('SELECT hash FROM __drizzle_migrations')
      .all()
      .map((row) => row.hash),
  )

  // Apply each migration that hasn't been applied
  for (const migration of EMBEDDED_MIGRATIONS) {
    const hash = migration.tag
    if (applied.has(hash)) {
      log('debug', `Skipping already applied: ${migration.tag}`)
      continue
    }

    log('info', `Applying migration: ${migration.tag}`)

    try {
      // Split by statement breakpoint and execute each statement
      const statements = migration.sql
        .split('--> statement-breakpoint')
        .map((s) => s.trim())
        .filter((s) => s.length > 0)

      for (const statement of statements) {
        rawDb.run(statement)
      }

      // Record migration as applied
      rawDb.run(
        'INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)',
        [hash, migration.when],
      )
    } catch (error) {
      log('error', `Failed to apply migration ${migration.tag}: ${error}`)
      throw error
    }
  }

  log('info', 'Embedded migrations complete')
}

/** The loading-page step of the slow steps; every other step is 'database'. */
const BOOT_STEP_OF: Record<string, BootStep> = {
  seed_songs: 'songs',
  seed_bible_translations: 'bibles',
  rebuild_fts_single_char_fix: 'search',
}

/**
 * Runs one migration/seed step with timing AND error attribution. On failure
 * the step name is reported to BOTH the on-disk log and PostHog (so a field
 * failure tells us exactly which migration broke), then rethrown so the boot
 * sequence still fails loudly — bootState reports the overall boot failure.
 */
function runStep(key: string, label: string, fn: () => void): void {
  setBootStep(BOOT_STEP_OF[key] ?? 'database')
  log('info', `${label}...`)
  const start = performance.now()
  try {
    fn()
  } catch (error) {
    reportError(error, 'migration', { migration: key })
    throw error
  }
  // biome-ignore lint/suspicious/noConsole: Startup timing logs
  console.log(`[startup] ${key}: ${(performance.now() - start).toFixed(1)}ms`)
}

export function runMigrations(rawDb: Database): MigrationResult {
  // Always use embedded migrations for consistency between dev and production
  // (same hash-based tracking regardless of environment).
  runStep('drizzle_migrations', 'Running Drizzle migrations', () =>
    runEmbeddedMigrations(rawDb),
  )
  log('info', 'Drizzle migrations complete')

  // Create FTS virtual tables (Drizzle cannot manage these)
  let ftsCreated = false
  runStep('fts_tables', 'Creating FTS tables', () => {
    ftsCreated = createFtsTables()
  })

  // Initialize presentation_state singleton row
  runStep('init_presentation_state', 'Initializing presentation state', () =>
    initializePresentationState(rawDb),
  )

  // Where the seeds remember each default they seeded, so they seed it once
  // (seedOnce): before every seed.
  runStep('track_seeded_defaults', 'Tracking seeded defaults', () =>
    trackSeededDefaults(rawDb),
  )

  // Seed system roles and permissions
  runStep('seed_roles', 'Seeding system roles', () => seedSystemRoles(rawDb))

  // Add auth columns (is_super_admin, password_hash) and bootstrap the
  // Super Admin owner account. Must run after seedSystemRoles so the admin
  // role exists for the new super admin to inherit its permissions.
  runStep('add_user_auth_fields', 'Running user auth fields migration', () =>
    addUserAuthFields(rawDb),
  )

  // Backfill the new song_versions.* permissions onto roles + users that
  // already had the matching songs.{create|edit|delete}. Without this,
  // operators who used to be able to link versions would silently lose
  // the affordance when the gate moves to dedicated perms. Must run
  // after seedSystemRoles so the admin role's freshly-seeded ALL_PERMISSIONS
  // already includes the new keys.
  runStep(
    'add_song_versions_permissions',
    'Running add song_versions permissions migration',
    () =>
      runOnce(rawDb, 'add_song_versions_permissions_v1', () =>
        addSongVersionsPermissions(rawDb),
      ),
  )

  // Backfill the new logs.view permission onto roles + users that already had
  // settings.edit, so settings editors keep the log access they had via the
  // Developer settings before the dedicated Logs section existed. Must run
  // after seedSystemRoles so the admin role already has logs.* from the seed.
  runStep(
    'add_logs_permissions',
    'Running add logs permissions migration',
    () =>
      runOnce(rawDb, 'add_logs_permissions_v1', () =>
        addLogsPermissions(rawDb),
      ),
  )

  // Add screen behavior columns BEFORE seeding default screens so the seed can
  // populate them straight from the factory fixture. close_on_escape replaces
  // the previous keep_visible_on_escape column with inverted semantics.
  runStep('add_close_on_escape', 'Running add close_on_escape migration', () =>
    addCloseOnEscape(rawDb),
  )

  // is_preview_screen: marks the screen mirrored in the in-app control-room
  // preview panel. Defaults the main (first primary) screen on existing DBs.
  runStep('add_preview_screen', 'Running add is_preview_screen migration', () =>
    addPreviewScreen(rawDb),
  )

  // is_hidden on song_categories: lets an admin hide a category (and its songs)
  // from the song browser without deleting anything.
  runStep(
    'add_category_hidden_flag',
    'Running add category is_hidden migration',
    () => addCategoryHiddenFlag(rawDb),
  )

  // open_on_startup on screens: whether the window opens automatically at
  // launch, split out of is_active. Before seed_screens so the seed can set it.
  runStep(
    'add_screen_open_on_startup',
    'Running add screen open_on_startup migration',
    () => addScreenOpenOnStartup(rawDb),
  )

  // monitor_name on screens: which physical display the projection window
  // belongs on. Before seed_screens so the seed can set it.
  runStep(
    'add_screen_monitor',
    'Running add screen monitor_name migration',
    () => addScreenMonitor(rawDb),
  )
  // One or more of them (CH-385): monitor_names, a list.
  runStep(
    'add_screen_monitor_names',
    'Turning the screens’ monitor into a list',
    () => addScreenMonitorNames(rawDb),
  )

  // show_chords on screens: chords above the lyrics, per screen. Before
  // seed_screens so the seed can set it.
  runStep(
    'add_screen_show_chords',
    'Running add screen show_chords migration',
    () => addScreenShowChords(rawDb),
  )

  // Screens are always on top by default now: switch existing ones on, once.
  runStep(
    'enable_screens_always_on_top',
    'Running enable screens always-on-top migration',
    () => enableScreensAlwaysOnTop(rawDb),
  )

  // Hearing without a key (CH-413): a service saved without its key.
  runStep(
    'hear_through_codex_without_a_key',
    'Hearing through Codex where no key was set',
    () => hearThroughCodexWithoutAKey(rawDb),
  )

  // The YouTube broadcast settings the operator sets (category, tags, DVR, …).
  runStep(
    'add_youtube_broadcast_settings',
    'Running add YouTube broadcast settings migration',
    () => addYouTubeBroadcastSettings(rawDb),
  )

  // Slide templates (CH-184): the tables, then the bundled designs, before
  // seed-screens gives each new screen a template of its own.
  runStep('add_slide_templates', 'Running add slide templates migration', () =>
    addSlideTemplates(rawDb),
  )
  runStep('seed_bundled_templates', 'Seeding bundled slide templates', () =>
    seedBundledTemplates(rawDb),
  )

  // Seed default screens
  runStep('seed_screens', 'Seeding default screens', () =>
    seedDefaultScreens(rawDb),
  )

  // Seed the default livestream scenes (once, on an install without scenes)
  runStep('seed_obs_scenes', 'Seeding default OBS scenes', () =>
    seedDefaultObsScenes(rawDb),
  )

  // Seed song categories (before songs, as songs reference categories)
  runStep('seed_song_categories', 'Seeding song categories', () =>
    seedSongCategories(rawDb),
  )

  // Add last_presented_at column to songs table (must run before seedSongs)
  runStep(
    'add_last_presented_at',
    'Running add last_presented_at migration',
    () => addLastPresentedAt(rawDb),
  )

  // Add song_groups table + song_group_id column for the Versions feature.
  // Must run before seedSongs so newly seeded songs see the column.
  runStep('add_song_groups', 'Running add song_groups migration', () =>
    addSongGroups(rawDb),
  )

  // Seed songs
  runStep('seed_songs', 'Seeding songs', () => seedSongs(rawDb))

  // Seed bible translations metadata
  let seededBibles = false
  runStep('seed_bible_translations', 'Seeding bible translations', () => {
    seededBibles = seedBibleTranslations(rawDb)
  })
  // A first start has just parsed the songs' and the Bibles' files (~66 MB):
  // left to itself, the collector still held them while the search index was
  // built, 130 to 220 MB more at the start's peak.
  if (seededBibles) Bun.gc(true)

  // Romanian's ș ț in the Bibles seeded with the cedilla ş ţ (not synced).
  runStep(
    'comma_below_bible_letters',
    'Running comma-below Bible letters migration',
    () => commaBelowBibleLetters(rawDb),
  )

  // Seed app settings (sidebar config, search synonyms, appearance, etc.)
  runStep('seed_app_settings', 'Seeding app settings', () =>
    seedAppSettings(rawDb),
  )

  // Remove secrets that older default settings seeded into installs
  runStep('remove_seeded_secrets', 'Removing seeded secrets', () =>
    removeSeededSecrets(rawDb),
  )

  // Clean up legacy shortcuts (searchSong, searchBible removed from codebase)
  runStep('migrate_shortcuts', 'Running shortcuts cleanup migration', () =>
    migrateShortcuts(rawDb),
  )

  // Give existing installs the default page keys (F4 upward) they lack
  runStep('assign_default_page_keys', 'Assigning default page keys', () =>
    assignDefaultPageKeys(rawDb),
  )

  // The WhatsApp page older default settings seeded opens inside the app
  runStep(
    'open_shipped_whatsapp_in_app',
    'Opening the seeded WhatsApp page inside the app',
    () => openShippedWhatsAppInApp(rawDb),
  )

  // The "only when Church Hub is in front" switch becomes a choice per key
  runStep(
    'move_focus_only_to_key_scopes',
    'Moving focus-only to key scopes',
    () => moveFocusOnlyToKeyScopes(rawDb),
  )

  // Convert legacy MIDI device indices to name-based persistence
  runStep(
    'migrate_midi_device_by_name',
    'Running MIDI device-by-name migration',
    () => migrateMidiDeviceByName(rawDb),
  )

  // Drop redundant 'key' column from songs table (keyLine is kept)
  runStep('drop_song_key_column', 'Running drop key column migration', () =>
    dropSongKeyColumn(rawDb),
  )

  // Extract keylines from first slide last paragraphs to keyLine field
  runStep(
    'extract_keylines_from_slides',
    'Running extract keylines migration',
    () => extractKeylinesFromSlides(rawDb),
  )

  // The song of each music file: moving the sample hymns moves their links.
  runStep(
    'add_song_music_links',
    'Running add song music links migration',
    () => addSongMusicLinks(rawDb),
  )

  // Seed sample music (only if no music folders exist yet)
  runStep('seed_sample_music', 'Seeding sample music', () =>
    seedSampleMusic(rawDb),
  )

  // One-shot rebuild of the FTS index after single-char tokens were filtered
  // out of normalizeForIndex (must run AFTER seed-songs so the rebuild has
  // something to index). Skipped on subsequent boots via app_settings flag.
  runStep(
    'rebuild_fts_single_char_fix',
    'Running FTS single-char rebuild migration',
    () => rebuildFtsForSingleCharFix(rawDb),
  )

  // Add backup_config table for the Google Drive backup feature
  runStep('add_backup_config', 'Running add backup_config migration', () =>
    addBackupConfig(rawDb),
  )

  // Add notes column to song_slides (per-slide speaker notes).
  runStep(
    'add_song_slide_notes',
    'Running add song_slide notes migration',
    () => addSongSlideNotes(rawDb),
  )

  // Add style_overrides column to song_slides (per-slide text styling).
  runStep(
    'add_song_slide_style_overrides',
    'Running add song_slide style overrides migration',
    () => addSongSlideStyleOverrides(rawDb),
  )

  // Add is_sung/sung_at to song_bookmarks (manual "already sung" marker).
  runStep(
    'add_song_bookmark_sung',
    'Running add song_bookmark sung migration',
    () => addSongBookmarkSung(rawDb),
  )

  // Drop the UNIQUE constraint on song_bookmarks.song_id so the same song can
  // be bookmarked more than once.
  runStep(
    'allow_duplicate_bookmarks',
    'Running allow duplicate bookmarks migration',
    () => allowDuplicateBookmarks(rawDb),
  )

  // Store Bible bookmarks as standard Markdown, carrying over the styles kept
  // in the old style_ranges JSON before that column is dropped.
  runStep(
    'convert_bible_bookmark_styles_to_markdown',
    'Running convert Bible bookmark styles to Markdown migration',
    () => convertBibleBookmarkStylesToMarkdown(rawDb),
  )

  // Add is_sung/sung_at to schedule_items so a schedule tracks which of its
  // songs were already sung, independently of the global bookmarks list.
  runStep(
    'add_schedule_item_sung',
    'Running add schedule_item sung migration',
    () => addScheduleItemSung(rawDb),
  )

  // Autoplay, loop, music volume and start-on-app-start of a presentation.
  runStep(
    'add_schedule_automation',
    'Running add schedule automation migration',
    () => addScheduleAutomation(rawDb),
  )

  // The settings of the music, video and verses items of a presentation.
  runStep(
    'add_schedule_item_config',
    'Running add schedule item config migration',
    () => addScheduleItemConfig(rawDb),
  )

  // A song item's MIDI file, its slides synced to the music.
  runStep(
    'add_schedule_item_midi',
    'Running add schedule item MIDI migration',
    () => addScheduleItemMidi(rawDb),
  )
  // How often a song item's tune plays.
  runStep(
    'add_schedule_item_midi_repeated',
    'Running add schedule item MIDI repeats migration',
    () => addScheduleItemMidiRepeated(rawDb),
  )

  // Notes on a presentation's items, and its blank screens' text (CH-488). Before
  // the sync's triggers, which read every column of an item.
  runStep('add_schedule_item_note', 'Adding notes to presentations', () =>
    addScheduleItemNote(rawDb),
  )

  // Presentations inside presentations, and the control room's queue.
  runStep(
    'add_schedule_nesting',
    'Running add schedule nesting migration',
    () => addScheduleNesting(rawDb),
  )

  // Merge the legacy `bible_passage` schedule items into the surviving
  // "Versete Biblice" shape (one versete_tineri slide holding the whole
  // passage). Must run after the Bible translations are seeded, because the
  // conversion reads the verses back out of the Bible tables.
  runStep(
    'merge_bible_passages_into_versete_tineri',
    'Running merge bible passages migration',
    () => mergeBiblePassagesIntoVerseteTineri(rawDb),
  )

  // Add background column to songs (per-song background override that
  // replaces the screen's background while the song is shown).
  runStep('add_song_background', 'Running add song background migration', () =>
    addSongBackground(rawDb),
  )

  // Per-song edit history (who changed what and when, with restore).
  runStep(
    'add_song_edit_history',
    'Running add song edit history migration',
    () => addSongEditHistory(rawDb),
  )

  // The user's own song sources: S3 storage, publications, subscriptions.
  runStep('add_song_sources', 'Running add song sources migration', () =>
    addSongSources(rawDb),
  )

  // Mixing's change log (Changes, Undo).
  runStep('add_mixing_changes', 'Running add mixing changes migration', () =>
    addMixingChanges(rawDb),
  )

  // The notifications history (song syncs, app updates), kept 60 days.
  runStep('add_notifications', 'Running add notifications migration', () =>
    addNotifications(rawDb),
  )

  // Bible verses by topic (T-203): the bundled topics, added on the first
  // start and refreshed on upgrade, the user's changes kept.
  runStep('add_bible_topics', 'Running add bible topics migration', () =>
    addBibleTopics(rawDb),
  )
  runStep('seed_bible_topics', 'Seeding Bible topics', () =>
    seedBibleTopics(rawDb),
  )
  // A topic's slide template, and a passage's own (T-902).
  runStep(
    'add_bible_topic_templates',
    'Running add bible topic templates migration',
    () => addBibleTopicTemplates(rawDb),
  )

  // Where the mixer's scene and song mixes were kept; the livestream's old
  // OBS-scene mixer rules and address move into it (then their tables go).
  runStep('add_mix_layers', 'Running add mix layers migration', () =>
    addMixLayers(rawDb),
  )
  runStep(
    'move_scene_mutes_into_mixing',
    'Moving the OBS scene mixer rules into Mixing',
    () => moveSceneMutesIntoMixing(rawDb),
  )
  // The automations people make, and what every automation did (CH-429);
  // what a church had set in Mixer › Slujbă moves into them.
  runStep('add_automations', 'Running add automations migration', () =>
    addAutomations(rawDb),
  )
  runStep(
    'move_mix_layers_into_automations',
    "Moving the mixer's scene and song mixes into Automations",
    () => moveMixLayersIntoAutomations(rawDb),
  )
  // The agent behind a mixing change made over MCP (CH-281).
  runStep('add_mixing_change_agent', 'Adding the agent to mixing changes', () =>
    addMixingChangeAgent(rawDb),
  )
  // Which mixer each change went to: the console or the virtual mixer (CH-324).
  runStep('add_mixing_change_mixer', 'Adding the mixer to mixing changes', () =>
    addMixingChangeMixer(rawDb),
  )
  // The virtual mixer's saved configurations (CH-324).
  runStep(
    'add_mixing_virtual_configs',
    'Running add mixing virtual configs migration',
    () => addMixingVirtualConfigs(rawDb),
  )
  // Agents' proposals, each for one mixer, applied or dismissed by a person (CH-325).
  runStep(
    'add_mixing_proposals',
    'Running add mixing proposals migration',
    () => addMixingProposals(rawDb),
  )
  // Agents' pages: HTML views an agent made (CH-281).
  runStep('add_mixing_pages', 'Running add mixing pages migration', () =>
    addMixingPages(rawDb),
  )
  runStep(
    'add_mixing_playbooks',
    'Running add mixing playbooks migration',
    () => addMixingPlaybooks(rawDb),
  )
  // A Sunday's step marks, and the agent session behind each run (CH-312).
  runStep(
    'add_mixing_playbook_marks',
    'Running add mixing playbook marks migration',
    () => addMixingPlaybookMarks(rawDb),
  )
  runStep('add_mixing_memory', 'Running add mixing memory migration', () =>
    addMixingMemory(rawDb),
  )
  runStep(
    'add_mixing_sound_notes',
    'Running add mixing sound notes migration',
    () => addMixingSoundNotes(rawDb),
  )
  // Rooms, the first one "main" (CH-294).
  runStep('add_mixing_rooms', 'Running add mixing rooms migration', () =>
    addMixingRooms(rawDb),
  )
  // Measurement mics' capture setups (CH-294).
  runStep(
    'add_mixing_capture_setups',
    'Running add mixing capture setups migration',
    () => addMixingCaptureSetups(rawDb),
  )
  // Mics and speakers from their datasheets, and mic calibrations (CH-291).
  runStep(
    'add_mixing_equipment_profiles',
    'Running add mixing equipment profiles migration',
    () => addMixingEquipmentProfiles(rawDb),
  )
  // Performers, bands and their songs, and a room's stage (CH-291).
  runStep(
    'add_mixing_performers',
    'Running add mixing performers migration',
    () => addMixingPerformers(rawDb),
  )
  runStep('add_mixing_stage', 'Running add mixing stage migration', () =>
    addMixingStage(rawDb),
  )
  // Console setups: each proposed layout of the whole console, applied and undone (CH-291).
  runStep(
    'add_mixing_console_setups',
    'Running add mixing console setups migration',
    () => addMixingConsoleSetups(rawDb),
  )
  // Host FX saved with a song, set again when it comes back (CH-295).
  runStep(
    'add_mixing_song_hostfx',
    'Running add mixing song Host FX migration',
    () => addMixingSongHostFx(rawDb),
  )
  // Multitrack recordings, their imports and analysis (CH-292).
  runStep(
    'add_mixing_recordings',
    'Running add mixing recordings migration',
    () => addMixingRecordings(rawDb),
  )
  // A restore point per console and owner, not one shared (CH-292's review).
  runStep(
    'key_routing_restores_by_owner',
    'Keying the routing restore points by owner',
    () => keyRoutingRestoresByOwner(rawDb),
  )
  // A recording's error said in the person's language (CH-292's review).
  runStep(
    'recording_errors_as_plan_text',
    'Saving recording errors as plan texts',
    () => recordingErrorsAsPlanText(rawDb),
  )
  // A listen's take kept as a recording, with what it soloed and the loop it heard (CH-307).
  runStep('add_recording_listen', 'Adding the listen take to recordings', () =>
    addRecordingListen(rawDb),
  )
  // The frames a recording lost, shown as a warning on it (CH-332).
  runStep(
    'add_recording_dropped_frames',
    'Adding the frames a recording dropped',
    () => addRecordingDroppedFrames(rawDb),
  )
  // Mixes put on USB for monitor audio, and what that overwrote (CH-293).
  runStep(
    'add_mixing_monitor_routings',
    'Running add mixing monitor routings migration',
    () => addMixingMonitorRoutings(rawDb),
  )
  // The Listen on now, kept across a reconnect or a restart (CH-303).
  runStep('add_mixing_listens', 'Running add mixing listens migration', () =>
    addMixingListens(rawDb),
  )
  // Ring-outs: a mic's gain raised into a mix until it rang, and the notches that held it (CH-298).
  runStep('add_mixing_ringouts', 'Running add mixing ring-outs migration', () =>
    addMixingRingouts(rawDb),
  )
  // OBS camera sync profiles (CH-296).
  runStep('add_mixing_obs_sync', 'Running add mixing OBS sync migration', () =>
    addMixingObsSync(rawDb),
  )
  // Host FX slots and the console routing each needs (CH-295).
  runStep(
    'add_mixing_hostfx_slots',
    'Running add mixing Host FX slots migration',
    () => addMixingHostFxSlots(rawDb),
  )

  // Mixing's snapshots, console backups and the Changes view's locators.
  runStep('add_mixing_scenes', 'Running add mixing scenes migration', () =>
    addMixingScenes(rawDb),
  )

  // Each user's own chord versions and picks; before add_sync, which gives
  // them their sync triggers.
  runStep('add_chord_versions', 'Running add chord versions migration', () =>
    addChordVersions(rawDb),
  )

  // Google Drive library sync: uuid identity columns, sync engine tables and
  // change-tracking triggers. Must run LAST so seeded rows get their uuid
  // backfilled without being marked as dirty local edits.
  runStep('note_names_known_before', 'Noting what this data last synced', () =>
    noteNamesKnownBefore(rawDb),
  )
  runStep('add_sync', 'Running add sync migration', () => addSync(rawDb))
  runStep('add_cloud_sync', 'Running add cloud sync migration', () =>
    addCloudSync(rawDb),
  )
  runStep('add_joined_edits', 'Running add joined edits migration', () =>
    addJoinedEdits(rawDb),
  )
  runStep('add_unknown_fields', 'Running add unknown fields migration', () =>
    addUnknownFields(rawDb),
  )

  // The default accounts (Public, Worship team, Worship team lead), once each. After the sync
  // tables (one fixed uuid per account on every device of a church) and
  // the settings (named in the app's language).
  runStep('seed_default_accounts', 'Seeding the default accounts', () =>
    seedDefaultAccounts(rawDb),
  )

  // What the default accounts gained since (#462), once, on installs that
  // already have them; then the chat for whoever runs the projection.
  runStep(
    'grant_default_account_permissions',
    'Granting the default accounts their new permissions',
    () => grantDefaultAccountPermissions(rawDb),
  )
  // And what they lost: Worship team proposes changes to presentations
  // instead of making them.
  runStep(
    'revoke_default_account_permissions',
    'Taking back what the default accounts no longer have',
    () => revokeDefaultAccountPermissions(rawDb),
  )
  runStep('grant_chat_to_presenters', 'Granting the chat to presenters', () =>
    grantChatToPresenters(rawDb),
  )

  // Permissions as this version names them: Music, Livestream and Live
  // translation out of settings.view (v1), and `mixing.use`, which v0.1.110
  // to v0.1.113 merged Mixing's view and control into, split again (v2).
  runStep('upgrade_permissions', 'Upgrading permission names', () => {
    runOnce(rawDb, 'upgrade_permissions_v1', () =>
      upgradeStoredPermissions(rawDb),
    )
    runOnce(rawDb, 'upgrade_permissions_v2', () =>
      upgradeStoredPermissions(rawDb),
    )
  })

  // Strip <i>, <b> and similar formatting tags from every song. After
  // add_sync on purpose: the cleaned songs are queued for the library sync,
  // so the cloud copy and the other devices get the clean text too.
  runStep(
    'strip_song_formatting_tags',
    'Running strip song formatting tags migration',
    () => stripSongFormattingTags(rawDb),
  )

  // The e2e song older default songs shipped (T-114). After add_sync, so
  // the library sync carries the delete to the cloud copy.
  runStep('remove_seeded_test_song', 'Removing the seeded test song', () =>
    removeSeededTestSong(rawDb),
  )

  // Current factory transitions on the screens that still have older ones.
  runStep(
    'upgrade_factory_transitions',
    'Running upgrade factory transitions migration',
    () => upgradeFactoryTransitions(rawDb),
  )

  // Every screen's own layouts become its template (after the steps above
  // that still upgrade those layouts in place).
  runStep(
    'move_screen_layouts_into_templates',
    'Moving screen layouts into slide templates',
    () => moveScreenLayoutsIntoTemplates(rawDb),
  )

  // Song lyrics left like the Bible and the Amin bottom-right, on the
  // templates still holding the old centred factory elements (after the
  // layouts moved into templates).
  runStep('align_factory_song_slides', 'Aligning the factory song slides', () =>
    alignFactorySongSlides(rawDb),
  )

  // The smooth slide dissolve on the templates still holding the old factory
  // crossfade (after the layouts moved into templates).
  runStep(
    'smooth_factory_slide_dissolve',
    'Smoothing the factory slide dissolve',
    () => smoothFactorySlideDissolve(rawDb),
  )

  // Chords per screen: the templates' chord switch moves to their screens and
  // the chord size becomes a share of the lyrics (after the layouts moved
  // into templates).
  runStep('move_chords_to_screens', 'Moving the chords switch to screens', () =>
    moveChordsToScreens(rawDb),
  )

  // "Amin" sits bottom-right on every screen: the stage design's top-left one
  // moves there, its last slide's lyrics ending above it.
  runStep('move_amen_bottom_right', 'Moving "Amin" to the bottom right', () =>
    moveAmenBottomRight(rawDb),
  )

  // The song's title and key in the Bible reference's colour, the stage's
  // title at the bottom, on the templates still holding the old defaults.
  runStep(
    'song_title_key_in_reference_color',
    "Giving the song title and key the reference's colour",
    () => songTitleKeyInReferenceColor(rawDb),
  )

  // Song typos are found through the songs_fts vocabulary now (T-128).
  runStep('drop_songs_trigram_index', 'Dropping the songs trigram index', () =>
    dropSongsTrigramIndex(rawDb),
  )

  // Each livestream's HLS, subtitles and events, uploaded to an S3 bucket.
  runStep('add_livestream_hls', 'Running add livestream HLS migration', () =>
    addLivestreamHls(rawDb),
  )

  // Webhooks: live events POSTed to the URLs the user sets up.
  runStep('add_webhooks', 'Running add webhooks migration', () =>
    addWebhooks(rawDb),
  )

  // The chat between the worship team and the control room, kept 30 days.
  runStep('add_chat_messages', 'Running add chat messages migration', () =>
    addChatMessages(rawDb),
  )
  // Its rooms (the messages so far go to "General") and their guest links.
  runStep('add_chat_rooms', 'Running add chat rooms migration', () =>
    addChatRooms(rawDb),
  )

  // What the worship team proposes to the control room, kept a service day.
  runStep('add_proposals', 'Running add proposals migration', () =>
    addProposals(rawDb),
  )
  // Each proposal is also a card in the first chat room.
  runStep('add_chat_proposal_cards', 'Adding proposal cards to the chat', () =>
    addChatProposalCards(rawDb),
  )

  // The chat's bridge to the church's encrypted cloud log (CH-246).
  runStep('add_chat_cloud_log', 'Adding the chat cloud log bridge', () =>
    addChatCloudLog(rawDb),
  )
  // The device each chat message was sent from (CH-392).
  runStep('add_chat_sender_device', 'Adding the device to chat messages', () =>
    addChatSenderDevice(rawDb),
  )
  // What the worship team proposes to change in a program, kept 30 days.
  runStep('add_program_proposals', 'Adding program proposals', () =>
    addProgramProposals(rawDb),
  )

  // The names gallery files were uploaded with.
  runStep('add_gallery_media_names', 'Adding gallery file names', () =>
    addGalleryMediaNames(rawDb),
  )

  // The effect type change whose new effect reset a setting (CH-323).
  runStep(
    'add_mixing_change_reset_of',
    'Linking the settings an effect change resets to it',
    () => addMixingChangeResetOf(rawDb),
  )

  // The agent's session behind a mixing change, for the change log's filters (CH-339).
  runStep(
    'add_mixing_change_session',
    'Adding the agent session to mixing changes',
    () => addMixingChangeSession(rawDb),
  )

  // Nothing is held by hand from automation any more (CH-380).
  runStep('drop_mixing_locks', 'Dropping the mixing locks', () =>
    dropMixingLocks(rawDb),
  )

  // A marker's note, and its place in the recording it was put in (CH-380).
  runStep('add_mixing_locator_notes', 'Adding notes to the markers', () =>
    addMixingLocatorNotes(rawDb),
  )

  // What a heavy job wrote so far, for one stopped half way (CH-400).
  runStep('add_heavy_job_steps', "Adding the heavy jobs' steps", () =>
    addHeavyJobSteps(rawDb),
  )

  // Which virtual mixer a saved configuration is of (CH-421).
  runStep(
    'add_virtual_config_mixer',
    'Adding the mixer to the virtual mixer configurations',
    () => addVirtualConfigMixer(rawDb),
  )

  // Sign-ins that may have been read on the church network (CH-443).
  runStep('add_device_sign_ins', "Adding the devices' sign-ins", () =>
    addDeviceSignIns(rawDb),
  )

  // Whether Church Hub connects to OBS at start is obeyed now (CH-451).
  runStep('connect_obs_at_start', 'Keeping OBS connected at start', () =>
    connectObsAtStart(rawDb),
  )

  // Which sounds in OBS are this Church Hub's, from before they were marked (CH-451).
  runStep('remember_old_obs_sounds', 'Noting its own sounds in OBS', () =>
    rememberOldObsSounds(rawDb),
  )

  // The history of the songs shown on the screens (CH-482).
  runStep('add_songs_shown', 'Adding the history of songs shown', () =>
    addSongsShown(rawDb),
  )

  return { ftsRecreated: ftsCreated }
}

/**
 * Ensures the presentation_state singleton row exists
 */
function initializePresentationState(db: Database): void {
  db.run(
    'INSERT OR IGNORE INTO presentation_state (id, is_presenting) VALUES (1, 0)',
  )
}
