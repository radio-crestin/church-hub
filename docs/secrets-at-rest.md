# Secrets at rest

How the desktop server keeps saved passwords, API keys and tokens encrypted in its database, and what that means for backups, restores and downgrades; and why no backup holds the chat.
Open this before you store a new secret, change backup or restore code, or help someone whose sign-ins vanished after a restore.

## The rule

Every secret goes through `app/apps/server/src/service/secret-store`. A feature's store seals a value with `sealSecret(value, place)` before it writes the value, and opens it with `openSecret(stored, place)` when it reads it.

To add a secret:

- If it lives in its own column, list the column in `stored-secrets/secretColumns.ts` and its place in `secretPlaces.ts`.
- If it is a field of an `app_settings` JSON value, list it in `secretSettingFields.ts`.
- If a user can change where it is sent (a host, an endpoint, a provider), declare those destination fields next to it (`destination` in `secretPlaces.ts` or `secretSettingFields.ts`). The feature's save keeps a stored secret only while they are unchanged (`requireSameDestination`, below).

The start-up check (below) then seals any plain copy, and logs one it finds unsealed afterwards as an error.

## The data key

One random 256-bit key per data folder seals everything. It never enters the database, so no backup of the database carries it.

| Where | Key kept in |
|---|---|
| macOS | `secret-key.json` in the data folder, mode 0600, kept out of Time Machine (never the Keychain: see below) |
| Windows | Credential Manager, under the same name |
| Linux desktop | Secret Service (GNOME Keyring, KWallet) via libsecret |
| No secret store (headless Linux, a locked-down PC) | `secret-key.json` in the data folder, mode 0600 |

- **How the server reaches the store.** The server talks to the OS store through `Bun.secrets`, which is built into the Bun runtime. The compiled sidecar therefore needs no native module, and `bun run smoke:sidecar` checks that it works.
- **The key file.** `secret-key.json` names the key's id and where the key lives (`"store": "os"`). On macOS, and when there is no store, it holds the key itself.
- **Choosing the store.** `CHURCH_HUB_SECRET_STORE=file` keeps the key in the file; the e2e suite always does. `CHURCH_HUB_SECRET_STORE=os` insists on the OS store. macOS ignores both and always uses the file.
- **What the user sees.** The Backup settings page and `GET /api/secret-store` say where the key is kept.
- **Why not the macOS Keychain.** The app is not code-signed, so every update (and every review build) is a new binary, and the Keychain asks for the user's password ("wants to use your confidential information") before it gives an item to a binary that didn't create it. A church PC can't stop for that at start. `Bun.secrets`' `allowUnrestrictedAccess` doesn't help: it calls `SecAccessCreate` with no trusted-app list, which Apple reads as "the creating app only", and the item's partition list names the binary's cdhash too (`data-key/osStoreAllowed.ts`).
  - So on macOS the key lives in `secret-key.json`, readable by this user only. `tmutil addexclusion` keeps it out of Time Machine, so a copy of the data folder never holds both the database and its key.
  - An install whose key is still in the Keychain (`"store": "os"`) never reads it: the next start makes a new key in the file, and the secrets sealed with the old one are cleared and listed to set up again, as after a restore from another computer. The old Keychain items stay; deleting "Church Hub" items in Keychain Access is safe.
- **A locked store.** If the store holds the key but can't be reached at start (a locked Linux keyring, a 20 s timeout), the server starts "locked":
  - sealed secrets read as missing;
  - saving one fails;
  - nothing is overwritten;
  - the next start, or a restore, tries again.

  The settings page tells the user to unlock the keyring and restart.
- **A missing key.** If the store answers that the key is gone (it was deleted), a new key is made. Values sealed with the old one are then forgotten, as after a restore from another computer.

## The format

`enc:v1:<key id>:<nonce>:<ciphertext + tag>`, with the last two in base64url.

- v1 is AES-256-GCM, with a random 12-byte nonce for every value and a 16-byte tag.
- The associated data is `church-hub:v1:<table>.<column>[:<row>]`, for example `server_secrets.value:live_translation_host_key` or `app_settings.value:songs_ai_search_config.apiKey`.
- A value copied to another row or field therefore fails its tag.
- An empty string stays empty: it means "not set".

## What is sealed

| Place | What |
|---|---|
| `server_secrets.value` | Signaling host keys (listener link, remote access), the cloud backup sign-in (#287), the church's chat keys (`chat_keys`, CH-239), the computer's certificate for the encrypted network link (`direct_link_identity`, [direct-link.md](direct-link.md)) |
| `youtube_auth.access_token`, `.refresh_token` | YouTube sign-in |
| `google_drive_auth.access_token`, `.refresh_token` | Google Drive backup sign-in |
| `cloud_sync.server_token`, `.read_url` | Cloud sync: the server's token, and the read path whose secret opens the library |
| `obs_config.password` | OBS WebSocket password (the OBS page still shows it, to type into OBS) |
| `song_source_storage.secret_access_key` | S3 secret key for published song sources |
| `users.token` | Each user's token (shown as a QR code; sign-in itself checks `token_hash`) |
| `app_sessions.session_token` | The system API token |
| `app_settings` `songs_ai_search_config`, `bible_ai_search_config`, `ai_search_config` → `apiKey` | AI search keys |
| `app_settings` `live_translation_settings` → `geminiApiKey`, `openaiApiKey` | Live translation keys |

Some secrets are not sealed because they are already safe:

- Password hashes (Argon2id) and token hashes (SHA-256) are already one-way.
- A device's own sign-in (`device_sign_ins`) is kept only as its SHA-256.
- The owner's sign-in ticket for cloud sync stays in memory only.

The settings API returns the AI and live-translation keys as `••••••••`. A form that sends the mask back keeps the saved key, and an empty value clears it. The denylist of server-secret keys (`isServerSecretKey`) stays as a second net.

**A saved secret is kept only for the address it was saved for.** A save that would keep a stored secret is refused with "re-enter the key for the new address" (400) if it also changes where that secret is sent. Otherwise anyone allowed to edit the setting could point it at their own server and receive the church's key without ever seeing it.

| Secret | Kept by | Destination fields |
|---|---|---|
| AI search `apiKey` | sending the mask | `provider`, `baseUrl` |
| S3 secret key | leaving it blank | `endpoint` |
| OBS password | leaving it out | `host`, `port` |
| Live translation keys | sending the mask | none: each key only goes to its own provider |

The AI and S3 forms ask for the key again as soon as the address changes.

**Nothing secret leaves the computer.** `isSecretSettingKey(key)` (service/settings) is true for a server-secret key or any row in `secretSettingFields.ts`. Anything that copies settings elsewhere, such as cloud sync's allow-list, refuses those rows whole. `e2e/cloud-sync.api.spec.ts` checks that no secret value, secret row, server secret or sealed value ever reaches the sync service.

## The start-up check

`initializeDatabase` runs the check after the migrations, on every start and after every restore (`importDatabase`, and the configurations part of a selective import). It runs as one transaction, so an interrupted run is simply done again on the next start.

- **Plain text** (stored by an older version) is sealed. The file is then rewritten (`VACUUM` and a WAL checkpoint), so no plain copy stays in freed pages or the WAL.
- **Sealed with another data folder's key on this computer** (a backup from the installed app restored into a review build, say): the key is found in the OS store by its id, and the value is sealed again with this folder's key. On macOS each data folder's key is in its own file, so such a value is cleared, as one from another computer.
- **Sealed on another computer** (its key is nowhere here): the value is forgotten, so its feature is set up again (next section).
- **Key store unreachable:** the value is kept as it is, for a later start.

It also seals the copies the app keeps next to `app.db`: `app-v<version>.db` from each upgrade, and `app.db.backup` from the last import.

## Backups and restores

**What leaves the computer holds no secret, not even sealed.**

- **Church Hub Cloud and Google Drive backups** are made from a copy with every secret taken out (`stripSecrets`, called by `backup/withoutSecrets.ts`): sign-ins are removed, keys and passwords emptied, and user and system tokens replaced by a `stripped:<row>` marker. The copy is then compacted, so no freed page keeps one. It records the features it left out in `secret_store_reset_features`, so a restore lists them.
- **Cloud sync** uploads songs, schedules and the user list without tokens, never secrets.
- **A backup saved on this computer** (a local backup or an export to a file) is a copy of `app.db` without the chat (below): the only backup that keeps the secrets, sealed with this computer's key. It is cleaned and compacted in a temp file next to `app.db`, then copied to the folder the user chose (`backup/saveBackupCopy.ts`).

The Backup page and both restore confirmations say so (`NotSavedInCloudNote`). `e2e/no-secrets-in-cloud.api.spec.ts` seeds every secret as a known value and checks that neither upload holds one, in plain text or sealed.

**Restoring a cloud or Drive backup** (`importKeepingSignIns`) keeps this computer's own sign-ins: each user (by uuid) and the system token keep the token they have here, and the Drive or cloud backup sign-in the restore ran with stays. A user only the backup knows gets a new token at start (`renewStrippedTokens`). Everything else is listed to set up again, as after a restore from another computer.

- **Same computer:** a restore of a local backup opens everything, because the key is still in the OS store or the key file.
- **Another computer:** the secrets can't be opened, and each one is reset so its feature asks to be set up again:

  | Feature | What the user does |
  |---|---|
  | YouTube | Sign in again |
  | Google Drive backups | Sign in again (a Drive restore keeps the sign-in it was made with) |
  | Church Hub Cloud backup | Sign in again (a cloud restore keeps the sign-in it was made with) |
  | Cloud sync | The church's owner recovers the church on this computer. A guest church is connected anew. |
  | Live translation | Re-enter the API keys. The listener link changes, and the dashboard says so once. |
  | Remote access | Phones scan the pairing code again |
  | AI search | Re-enter the API key |
  | OBS | Re-enter the password |
  | Song sources | Re-enter the S3 secret key |
  | Users | Each user gets a new token: phones sign in again |
  | Chat key | Nothing: a new key is made on next use, and paired phones give the old generations back when they connect, so the history stays readable (not listed) |

  The Backup page, and the Developer page where a database is imported, list what was reset until the user dismisses it. Each row links to the page where that feature is set up again (`GET /api/secret-store`, `DELETE /api/secret-store/reset-features`). A restore reloads the window on the page it ran from, so the list shows right away.

Secrets stay on the computer that saved them, by decision: there is no passphrase export for moving them, and a local backup restored on another computer resets them like a cloud one. Setting the features up again takes a few minutes, while a portable secrets file would be one more thing to leak.

## No backup holds the chat

Every backup (local, an export to a file, Google Drive, Church Hub Cloud) leaves out the chat and the proposals: each `chat_*` table (rooms, messages, guest links) and `proposals` is emptied in the copy (`backup/withoutChat.ts`, called by `exportBackupCopy` and the cloud upload's `splitCopy`), and the copy is compacted, so no freed page keeps a message. Why:

- **It is people's words, in plain text.** What the worship team, the control room and guests write to each other is personal, and it isn't sealed like a secret. A backup would carry it to a Drive account, a cloud bucket or a USB stick, out of the church computer's reach.
- **It is meant to go.** Messages are kept 30 days and proposals one service day, then deleted (`startChatCleanup`, `startProposalCleanup`). Backups are kept for months, so a backup would keep every message far past that promise.
- **There is nothing to restore.** An old conversation and proposals already answered are no use after a restore, and a guest link brought back from a backup could let a guest in again.

A restore brings the chat back empty: the restored database has no chat rows, and the `add-chat-rooms` migration, run at every start and after every restore, gives it its first room, "General". The rooms the church added are made again, and the chat this computer had before the restore goes with the database the restore replaces. A backup made before v0.1.110 still holds its chat, and restores it. `e2e/no-chat-in-backups.api.spec.ts` seeds each chat table with a canary and checks that none of the four backups holds a row or the text, and that restoring a cloud and a local backup works, with an empty chat.

## Downgrades

An older version can't read sealed values: it sees `enc:v1:…` strings. After a downgrade, sign in again and re-enter the keys as on another computer. The version copies (`app-v<version>.db`) are sealed too, so restoring one of them into an older version is the same.
