/** The other versions kept with the row `uuid` names (otherVersionsStore). */
const otherVersions = (entityType: string, uuid: string) =>
  `json(COALESCE((SELECT versions FROM sync_other_versions
     WHERE entity_type = '${entityType}' AND entity_uuid = ${uuid}), '[]'))`

/** The rows of an ordered `from`, each as `fields`, as a JSON list. */
const listOf = (fields: string, from: string) =>
  `json((SELECT json_group_array(json_object(${fields})) FROM (${from})))`

const SONG_JSON = `json_object(
  'uuid', s.uuid, 'title', s.title,
  'categoryUuid', (SELECT uuid FROM song_categories WHERE id = s.category_id),
  'groupUuid', (SELECT uuid FROM song_groups WHERE id = s.song_group_id),
  'sourceFilename', s.source_filename, 'author', s.author,
  'copyright', s.copyright, 'ccli', s.ccli, 'tempo', s.tempo,
  'timeSignature', s.time_signature, 'theme', s.theme,
  'altTheme', s.alt_theme, 'hymnNumber', s.hymn_number,
  'keyLine', s.key_line, 'presentationOrder', s.presentation_order,
  'alternateTitles', s.alternate_titles, 'background', s.background,
  'updatedAt', s.updated_at,
  'tagUuids', json((SELECT json_group_array(t.uuid)
    FROM song_tag_assignments a JOIN song_tags t ON t.id = a.tag_id
    WHERE a.song_id = s.id)),
  'slides', ${listOf(
    `'content', content, 'chords', chords, 'label', label, 'notes', notes,
     'styleOverrides', style_overrides, 'sortOrder', sort_order`,
    'SELECT * FROM song_slides WHERE song_id = s.id ORDER BY sort_order, id',
  )},
  'otherVersions', ${otherVersions('song', 's.uuid')})`

const SCHEDULE_ITEM_FIELDS = `
  'itemType', i.item_type,
  'songUuid', (SELECT uuid FROM songs WHERE id = i.song_id),
  'slideType', i.slide_type, 'slideContent', i.slide_content,
  'biblePassageReference', i.bible_passage_reference,
  'biblePassageTranslation', i.bible_passage_translation,
  'obsSceneName', i.obs_scene_name, 'note', i.note, 'itemConfig', i.item_config,
  'childScheduleUuid',
    (SELECT uuid FROM schedules WHERE id = i.child_schedule_id),
  'advanceSeconds', i.advance_seconds, 'isSung', i.is_sung,
  'sungAt', i.sung_at, 'sortOrder', i.sort_order,
  'bibleVerses', ${listOf(
    `'verseId', verse_id, 'reference', reference, 'text', text,
     'sortOrder', sort_order`,
    `SELECT * FROM schedule_bible_passage_verses
      WHERE schedule_item_id = i.id ORDER BY sort_order, id`,
  )},
  'verseteTineri', ${listOf(
    `'personName', person_name, 'translationId', translation_id,
     'bookCode', book_code, 'bookName', book_name, 'reference', reference,
     'text', text, 'startChapter', start_chapter, 'startVerse', start_verse,
     'endChapter', end_chapter, 'endVerse', end_verse,
     'sortOrder', sort_order`,
    `SELECT * FROM schedule_versete_tineri_entries
      WHERE schedule_item_id = i.id ORDER BY sort_order, id`,
  )}`

const SCHEDULE_JSON = `json_object(
  'uuid', s.uuid, 'title', s.title, 'description', s.description,
  'playback', json_object(
    'autoplaySeconds', s.autoplay_seconds,
    'autoplayByText', s.autoplay_by_text, 'loop', s.loop,
    'musicVolume', s.music_volume, 'startOnAppStart', s.start_on_app_start,
    'startTrigger', s.start_trigger, 'stopTrigger', s.stop_trigger),
  'updatedAt', s.updated_at,
  'items', json((SELECT json_group_array(json_object(${SCHEDULE_ITEM_FIELDS}))
    FROM (SELECT * FROM schedule_items WHERE schedule_id = s.id
      ORDER BY sort_order, id) i)),
  'otherVersions', ${otherVersions('schedule', 's.uuid')})`

/**
 * The rows joined when two devices changed them (joinEdits), each as the
 * JSON of its library row (serializeSongs, serializeLibrary): its table,
 * the tables of its parts, and how a part names its row.
 */
export const JOINED_TABLES = [
  {
    entityType: 'song',
    table: 'songs',
    json: SONG_JSON,
    parts: [
      { table: 'song_slides', rowId: 'R.song_id' },
      { table: 'song_tag_assignments', rowId: 'R.song_id' },
    ],
  },
  {
    entityType: 'schedule',
    table: 'schedules',
    json: SCHEDULE_JSON,
    parts: [
      { table: 'schedule_items', rowId: 'R.schedule_id' },
      ...[
        'schedule_bible_passage_verses',
        'schedule_versete_tineri_entries',
      ].map((table) => ({
        table,
        rowId:
          '(SELECT schedule_id FROM schedule_items WHERE id = R.schedule_item_id)',
      })),
    ],
  },
] as const
