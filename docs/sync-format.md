# The sync format: many app versions, one church
A church's computers and phones are never all on the same version of the app. This page says how what they share may change, so that no version takes anything away from another.

## The rule
1. **Only add.** A new field, setting or kind of row is added next to the old ones. Never rename one, never reuse a name for something else, never change what a value means. What nobody needs any more is left empty, not taken out.
2. **Always write every field the version knows**, also when it is empty (`null`, `[]`, `''`). A field that isn't there means "this version doesn't know it", and then it stays as it is.
3. **Say that a field is new.** `types.ts` and `unknown-fields/shapes.ts` (`app/apps/server/src/service/sync/`) list every field; a new one is marked `later`. The compiler asks for it. One whose column starts with something other than empty or 0 goes in `COLUMN_DEFAULTS` too. Its column is added before `add_sync` in `db/migrations/index.ts`: the sync's triggers read every column of a row, so on a new install or an old church's data the server can't start without it.
4. **A field that holds JSON as text** (an item's `itemConfig`, a song's `background`, a setting's value) is one value: whoever edits it writes the whole of it, and an older version drops what it doesn't know inside. Put what must survive that in a field of its own.

Most releases change nothing here, or only add. Then every version since v0.1.129 keeps working with every other, and nobody has to do anything.

## What the app does about it (since v0.1.129)
| When | What happens |
|---|---|
| It reads a field it doesn't know | It keeps it beside the row (`sync_unknown_fields`) and sends it back with the row's next edit. |
| An older version's edit left a field out | What this device holds of it stays, and goes back to the church at once (`holdsMore`, `queueRestored`): the church PC and super admins' devices do this. |
| A device never had anything in a field the church's row leaves out | It doesn't write "empty" there (`sync_left_out`), so it can't clear what another device still holds. |
| It is updated and knows more than before | It reads the whole church once more (`sync_known_names`, `readAgain`), in a helper process and not during a service. What the versions before v0.1.129 had skipped is told from the data they left (`note-names-known-before.ts`), also after several updates. An edit still to send may stand on the church's row as those versions kept it, with fields they had no place for: these are taken out of it, so that nothing reads as emptied here. Until then the kinds of rows it skipped something of wait; accounts and permissions never do. |
| Its row and the church's are the same edit (same time, nothing waiting here), and something is empty only here | Some older version skipped it once: it is taken from the church. |
| After such an update, the Google Drive file is empty where this device had skipped something | An earlier version here may have emptied it there: the file no longer says anything about it, and a device that still holds it sends it back. |
| The church's data is in a newer format than its own, or the hub takes no format this old | It stops, says "Update to sync", and keeps its edits. Everything else works on. |

What a person emptied stays empty: that is an edit, not a missing field.

## The format number
There is one number, not a list of app versions: `SYNC_FORMAT` in `app/apps/server/src/service/sync/constants.ts`.

| Format | Versions | What it means |
|---|---|---|
| 1 | up to v0.1.128 | They name no format, and drop what they don't know. |
| 2 | since v0.1.129 | They keep what they don't know. |

- **Google Drive**: the file carries the number. Once a computer with a newer format has synced, older ones stop with "update the app to sync" and keep their changes (v0.1.102 does this too).
- **The church's cloud**: the app sends its number with each change. The hub keeps one number, the lowest it takes (`churchhub-backend/src/sync/requireSyncFormat.ts`). Below it, the hub answers 426 `update_required`. Never 401, 403 or 404 for this: those make an app leave its church, or undo its edits.

### Raising it
Raise `SYNC_FORMAT` only for a change older versions can't live with, one the rule above can't carry. Fixing a bug or adding a field is no reason.

1. **The user decides**, both that the format goes up and when the hub stops taking the old one. An agent asks, and never does either by itself.
2. The new version is offered to every church, and **at least 90 days** pass, so they can update.
3. Then the hub's lowest number goes up. That needs a restart of the hub, with the user's yes.

The hub's lowest is 1 today: it refuses nobody. **Before it becomes 2**, no computer that syncs through the cloud may still be on v0.1.118 or older. Those merge "the newest edit wins", so a refused one can still lose an edit when the same song is changed on another computer meanwhile. Versions since v0.1.119 keep both.

## The tests
- `released-versions-drive.api.spec.ts` and `released-versions-cloud.api.spec.ts` run the real older versions, from their tags, in one church with this one: edits on both sides, a refused computer, then its update. They are part of every release's full run. A version leaves their lists once its format is refused for good; the version churches are offered is always in one of them.
- `unknown-fields.api.spec.ts` plays a newer version that adds fields, and an older one that drops them.
