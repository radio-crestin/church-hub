/**
 * `db/writeSoon.ts` in the browser build: written at once. Nothing else
 * writes to a browser's database, and what a request changed is stored
 * before its answer goes out (answerDurably).
 */
export function writeSoon(
  _key: string,
  write: () => void,
  onSaved?: () => void,
): void {
  write()
  onSaved?.()
}

export function saveBeforeAnswer(): void {}

export function saveWaitingWrites(): void {}
