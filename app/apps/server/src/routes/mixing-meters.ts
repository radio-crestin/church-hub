import type { CheckPermission } from '../middleware/route-permissions'
import { MixingInputError } from '../service/mixing'
import { isStreaming } from '../service/mixing/meters/consoleMeters'
import { issueMeterTicket } from '../service/mixing/meters/meterTickets'
import {
  describeRecording,
  getLevels,
  getMeters,
  getRta,
  latestSpectrogram,
  type MeterCategory,
  startRtaRecording,
  stopRtaRecording,
} from '../service/mixing/tools'

/** A whole number from the query, within its range, or undefined when absent. */
function wholeParam(
  url: URL,
  name: string,
  min: number,
  max: number,
): number | undefined {
  const raw = url.searchParams.get(name)
  if (raw === null) return undefined
  const value = Number(raw)
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new MixingInputError(
      `\`${name}\` is a whole number, ${min} to ${max}`,
    )
  }
  return value
}

function kindParam(url: URL): 'frequency' | 'strips' | undefined {
  const kind = url.searchParams.get('kind')
  if (kind === null) return undefined
  if (kind !== 'frequency' && kind !== 'strips') {
    throw new MixingInputError('`kind` is frequency or strips')
  }
  return kind
}

/** /api/mixing meters, analyser and spectrograms (service/mixing/meters); null for any other route. */
export async function answerMixingMeters(
  req: Request,
  url: URL,
  readJson: () => Promise<unknown>,
  checkPermission: CheckPermission,
): Promise<Response | null> {
  switch (`${req.method} ${url.pathname}`) {
    case 'POST /api/mixing/meters/ticket':
      return Response.json({
        data: {
          ticket: issueMeterTicket({
            hearsInputs: checkPermission('mixing.control') === null,
          }),
        },
      })
    case 'GET /api/mixing/meters/streaming':
      return Response.json({
        data: {
          levels: isStreaming('levels'),
          rta: isStreaming('rta'),
          console: isStreaming('console'),
        },
      })
    case 'GET /api/mixing/meters':
      return Response.json({
        data: await getMeters(
          (url.searchParams.get('category') ?? 'all') as MeterCategory,
        ),
      })
    case 'GET /api/mixing/levels':
      return Response.json({ data: await getLevels() })
    case 'GET /api/mixing/rta':
      return Response.json({ data: await getRta() })
    case 'POST /api/mixing/rta/recording': {
      const body = ((await readJson().catch(() => ({}))) ?? {}) as {
        intervalMs?: number
        maxDurationSeconds?: number
        source?: string | null
      }
      return Response.json({ data: await startRtaRecording(body) })
    }
    case 'DELETE /api/mixing/rta/recording':
      return Response.json({ data: stopRtaRecording() })
    case 'GET /api/mixing/rta/recording/summary':
      return Response.json({
        data: {
          text: describeRecording(wholeParam(url, 'maxColumns', 10, 300)),
        },
      })
    case 'GET /api/mixing/rta/recording/spectrogram': {
      const { png, kind, width, height } = latestSpectrogram({
        kind: kindParam(url),
        maxColumns: wholeParam(url, 'maxColumns', 10, 1000),
        cellWidth: wholeParam(url, 'cellWidth', 1, 20),
        cellHeight: wholeParam(url, 'cellHeight', 1, 30),
      })
      return new Response(new Uint8Array(png), {
        headers: {
          'Content-Type': 'image/png',
          'Cache-Control': 'no-store',
          'X-Spectrogram': JSON.stringify({ kind, width, height }),
        },
      })
    }
    default:
      return null
  }
}
