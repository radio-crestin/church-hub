/** The quietest level a meter shows; below it, the bar is empty. */
export const METER_FLOOR_DB = -60

/** Above this a level draws in `text`, not `text-label` (docs/design/mixing.md). */
export const HOT_DB = -6

/** A level's height on a meter, 0 (floor) to 1 (full scale). */
export function meterPosition(db: number): number {
  return Math.min(1, Math.max(0, (db - METER_FLOOR_DB) / -METER_FLOOR_DB))
}
