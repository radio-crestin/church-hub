import { getRawDatabase } from '../../db'

/** Most generations the PC keeps an entry for: one per removal, and room for more. */
const MAX_PROOFS = 500

/** A log entry sealed with a generation the PC lacks. */
export interface ChatKeyProof {
  keyId: string
  messageId: string
  ciphertext: string
}

/**
 * Keeps an entry the PC couldn't read, for a generation it lacks: a key a
 * device gives back for it is taken only if it opens this one. The first
 * a PC wrote (`userId` null: no member can append as one) stands; a
 * member's stands only until one comes.
 */
export function upsertChatKeyProof(
  entry: ChatKeyProof & { userId: string | null },
): void {
  getRawDatabase()
    .query(
      `INSERT INTO chat_cloud_key_proofs (key_id, message_id, ciphertext, by_pc)
       SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM chat_cloud_key_proofs) < ?5
       ON CONFLICT(key_id) DO UPDATE SET message_id = ?2, ciphertext = ?3, by_pc = ?4
       WHERE ?4 = 1 AND by_pc = 0`,
    )
    .run(
      entry.keyId,
      entry.messageId,
      entry.ciphertext,
      entry.userId === null ? 1 : 0,
      MAX_PROOFS,
    )
}

/** The entry kept for a generation the PC lacks, or null. */
export function readChatKeyProof(keyId: string): ChatKeyProof | null {
  return (
    getRawDatabase()
      .query<ChatKeyProof, [string]>(
        `SELECT key_id AS keyId, message_id AS messageId, ciphertext
         FROM chat_cloud_key_proofs WHERE key_id = ?`,
      )
      .get(keyId) ?? null
  )
}
