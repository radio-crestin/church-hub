import { ends } from './ends'
import { findTables } from './findTables'
import { firstLongest } from './firstLongest'
import { maxAbs } from './maxAbs'
import { orientationFromName } from './orientationFromName'
import { round } from './round'
import { sameRows } from './sameRows'
import type { CalibrationRow, CalibrationSummary, EquipmentFile } from './types'
import { validateCalibration } from './validateCalibration'
import { MixingInputError } from '../console/mixingErrors'

export interface CalibrationOptions {
  orientationDeg?: 0 | 90
  type?: CalibrationSummary['type']
  serial?: string
}

/**
 * A calibration file read, validated and normalised to one "Hz dB [phase]"
 * table: in a .zip the file for the asked orientation (else the longest),
 * its type from a serial (per-unit) or "generic" in its name.
 */
export async function parseCalibration(
  file: EquipmentFile,
  options: CalibrationOptions,
): Promise<{ summary: CalibrationSummary; rows: CalibrationRow[] }> {
  let found = await findTables(file)
  if (!found.length) {
    throw new MixingInputError(
      `No calibration table (frequency, dB[, phase]) found in ${file.fileName}`,
    )
  }
  const { orientationDeg } = options
  if (orientationDeg !== undefined) {
    const matching = found.filter(
      (table) => orientationFromName(table.name) === orientationDeg,
    )
    if (matching.length) found = matching
  }
  const chosen = firstLongest(found)
  const { problems, warnings } = validateCalibration(chosen.rows)
  if (problems.length) {
    throw new MixingInputError(`${chosen.name}: ${problems.join('; ')}`)
  }
  const hasPhase =
    chosen.rows.every((row) => row.length > 2) &&
    maxAbs(chosen.rows.map((row) => row[2] ?? 0)) <= 360
  const rows = hasPhase
    ? chosen.rows
    : chosen.rows.map(([hz, db]): CalibrationRow => [hz, db])
  const [minHz, maxHz] = ends(rows.map(([hz]) => hz))
  const others = found.filter((table) => table.name !== chosen.name)
  const same = others.filter((table) => sameRows(table.rows, chosen.rows))
  const different = others.filter((table) => !same.includes(table))
  const serial = options.serial?.trim() || chosen.serial
  const saysGeneric = [file.source, chosen.name, ...same.map((t) => t.name)]
    .join('\n')
    .toLowerCase()
    .includes('generic')
  const orientation = orientationDeg ?? orientationFromName(chosen.name)
  if (different.length) {
    const hint =
      orientationDeg === undefined
        ? ' (pass orientationDeg 0 or 90 to choose)'
        : ''
    warnings.push(
      `the archive also holds ${different.map((t) => t.name).join(', ')} with different values; used ${chosen.name}${hint}`,
    )
  }
  return {
    rows,
    summary: {
      source: file.source,
      sourceFile: file.fileName,
      member: chosen.name === file.fileName ? null : chosen.name,
      importedAt: new Date().toISOString(),
      type:
        options.type ??
        (serial ? 'per-unit' : saysGeneric ? 'generic' : 'unknown'),
      ...(serial && { serial }),
      ...(orientation !== undefined && { orientationDeg: orientation }),
      points: rows.length,
      minHz,
      maxHz,
      maxDeviationDb: round(maxAbs(rows.map((row) => row[1])), 2),
      hasPhase,
      ...(chosen.sensFactorDb !== null && {
        sensitivityFactorDb: chosen.sensFactorDb,
      }),
      warnings,
    },
  }
}
