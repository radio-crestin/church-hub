/**
 * SQL: a message, or the card of a proposal among those the reader may see
 * (its one parameter: their ids as a JSON array).
 */
export const SHOWN_TO_READER = `(proposal_id IS NULL
  OR proposal_id IN (SELECT value FROM json_each(?)))`
