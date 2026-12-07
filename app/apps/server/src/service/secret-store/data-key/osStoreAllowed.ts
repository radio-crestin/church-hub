/**
 * Whether this computer's OS secret store may hold the data key. Never on
 * macOS: the app is not code-signed, so every update is a new binary, and
 * the Keychain asks for the user's password before it gives an item to a
 * binary that didn't create it. Bun.secrets can't prevent that: its
 * `allowUnrestrictedAccess` passes no trusted-app list to SecAccessCreate,
 * which Apple reads as "the creating app only", and the item's partition
 * list names the binary's cdhash too.
 */
export const osStoreAllowed = () => process.platform !== 'darwin'
