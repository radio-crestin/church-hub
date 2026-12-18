import { changeRoom } from './changeRoom'
import type { MeasurementInput } from './schemas'
import { slugify } from './slugify'
import { stripUndefined } from './stripUndefined'
import type { MeasurementLink } from './types'
import { uniqueId } from './uniqueId'

/** Adds a measurement to the room's history, or changes the one with this id. */
export function linkMeasurement(
  roomId: string,
  input: MeasurementInput,
): MeasurementLink {
  let saved!: MeasurementLink
  changeRoom(roomId, (room) => {
    const date = input.date ?? new Date().toISOString()
    const id =
      input.id ??
      uniqueId(`${date.slice(0, 10)}-${slugify(input.title)}`, (c) =>
        room.measurements.some((m) => m.id === c),
      )
    saved = { ...stripUndefined(input), id, date }
    const index = room.measurements.findIndex((m) => m.id === id)
    if (index >= 0) room.measurements[index] = saved
    else room.measurements.push(saved)
  })
  return saved
}
