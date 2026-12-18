import { MixingInputError } from '../service/mixing'
import {
  importCalibration,
  importMicResponse,
  MAX_FILE_BYTES,
  micReport,
  readLimitedBody,
} from '../service/mixing/equipment'

const UPLOAD_PATH =
  /^\/api\/mixing\/equipment\/([^/]+)\/(calibration|response)$/

/** The calibration options an upload's query gives: orientationDeg, type, serial. */
const isCalibrationType = (type: string): type is 'generic' | 'per-unit' =>
  type === 'generic' || type === 'per-unit'

function calibrationOptions(url: URL) {
  const orientation = url.searchParams.get('orientationDeg')
  const type = url.searchParams.get('type')
  if (orientation !== null && orientation !== '0' && orientation !== '90') {
    throw new MixingInputError('`orientationDeg` is 0 or 90')
  }
  if (type !== null && !isCalibrationType(type)) {
    throw new MixingInputError('`type` is generic or per-unit')
  }
  return {
    ...(orientation !== null && {
      orientationDeg: Number(orientation) as 0 | 90,
    }),
    ...(type !== null && { type }),
    serial: url.searchParams.get('serial') ?? undefined,
  }
}

/**
 * POST /api/mixing/equipment/{micId}/calibration and …/response: a
 * calibration or response file from the browser, as the raw body with its
 * name in `?name=`; the same import as the equipment tools. Null for any
 * other route.
 */
export async function answerMixingEquipment(
  req: Request,
  url: URL,
): Promise<Response | null> {
  const match = req.method === 'POST' && url.pathname.match(UPLOAD_PATH)
  if (!match) return null
  const micId = decodeURIComponent(match[1] ?? '')
  const name = url.searchParams.get('name')?.trim()
  if (!name) throw new MixingInputError('`name` is the file name: ecm8000.zip')
  const declared = Number(req.headers.get('content-length') ?? 0)
  const bytes =
    declared > MAX_FILE_BYTES
      ? null
      : await readLimitedBody(req.body, MAX_FILE_BYTES)
  if (!bytes) {
    return Response.json(
      { error: 'The file is larger than 20 MB' },
      { status: 413 },
    )
  }
  const file = { bytes, fileName: name }
  if (match[2] === 'calibration') {
    const { mic, calibration } = await importCalibration(
      micId,
      file,
      calibrationOptions(url),
    )
    return Response.json({ data: { mic: mic.name, calibration } })
  }
  const { mic, curve, warnings } = await importMicResponse(
    micId,
    file,
    url.searchParams.get('curveSource') ?? undefined,
  )
  return Response.json({
    data: { profile: mic, curve, warnings, report: micReport(mic) },
  })
}
