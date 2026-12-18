import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'
import JSZip from 'jszip'

/**
 * Mixing's equipment (CH-291): the built-in mic library and what a mic's
 * response means for its channel, profiles people add, and measurement-mic
 * calibrations imported from pasted text, an uploaded file or a link (https
 * only, never a private address, 20 MB at most). A caller with view rights
 * reads but never imports.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

const RUN = `${Date.now()}`

async function tool(
  request: APIRequestContext,
  name: string,
  input: object,
  status = 200,
) {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(status)
  return (await res.json()) as { data: any; error?: string }
}

/** A REW/miniDSP per-unit file: a Sens Factor header, the serial, 9 rows. */
const UMIK_CAL = [
  '"Sens Factor =-1.378dB, AGain =18dB, SERNO: 7023456"',
  ...[
    [10, -3.2],
    [20, -1.1],
    [50, -0.3],
    [100, 0],
    [1000, 0],
    [5000, 0.6],
    [10000, 1.4],
    [15000, 2.2],
    [20000, 3],
  ].map(([hz, db]) => `${hz}\t${db}`),
].join('\n')

/** A pair of files made 0° and 90°, as miniDSP ships them in one .zip. */
async function calibrationZip(): Promise<Buffer> {
  const rows = (tilt: number) =>
    [20, 50, 100, 200, 500, 1000, 5000, 10000, 20000]
      .map((hz) => `${hz} ${hz > 5000 ? tilt : 0}`)
      .join('\n')
  const zip = new JSZip()
  zip.file('7023456/desktop.ini', '[.ShellClassInfo]')
  zip.file('7023456/7023456.txt', rows(1))
  zip.file('7023456/7023456_90deg.txt', rows(4))
  return zip.generateAsync({ type: 'nodebuffer' })
}

/** A vocal mic measured in absolute SPL, comma decimals: normalised to 0 dB at 1 kHz on import. */
const SPL_CSV = [
  'Frequency (Hz);SPL (dB)',
  '50;80,0',
  '100;86,0',
  '200;89,0',
  '500;90,0',
  '1000;90,0',
  '2000;91,5',
  '4000;95,0',
  '5000;95,5',
  '8000;92,0',
  '12000;86,0',
].join('\n')

/** A request from this computer with no credentials at all: view rights only. */
function anonymous() {
  return playwrightRequest.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
  })
}

test.describe('Mixing: equipment profiles, mic responses and calibrations', () => {
  test.describe.configure({ mode: 'serial' })

  const measurementMic = `E2E Measurement Mic ${RUN}`
  let measurementId = ''

  test.afterAll(async ({ request }) => {
    for (const id of [measurementId, 'sennheiser-e609-silver']) {
      if (id)
        await request.post('/api/mixing/tools/equipment_remove_profile', {
          data: { id },
        })
    }
  })

  test("the library's mics, and a mic's response with a starting EQ", async ({
    request,
  }) => {
    const library = (
      await tool(request, 'equipment_mic_library', {
        purpose: 'stage',
      })
    ).data as Array<{ id: string; builtIn: boolean; hasResponseCurve: boolean }>
    expect(library.length).toBeGreaterThanOrEqual(24)
    expect(library).toContainEqual(
      expect.objectContaining({
        id: 'shure-sm58',
        builtIn: true,
        hasResponseCurve: true,
      }),
    )

    const report = (
      await tool(request, 'equipment_mic_response', { id: 'SM58' })
    ).data
    expect(report.id).toBe('shure-sm58')
    expect(report.response.source).toContain('pubs.shure.com')
    expect(report.response.presencePeak.db).toBeGreaterThan(2)
    const at1k = report.response.points.find(([hz]: number[]) => hz === 1000)
    expect(at1k[1]).toBe(0)
    expect(report.response.compensationEq.length).toBeGreaterThan(0)
    for (const band of report.response.compensationEq) {
      expect(band.type).toBe('peq')
      expect(Math.abs(band.gainDb)).toBeLessThanOrEqual(6)
    }
    expect(report.polar.pattern).toBe('cardioid')
    expect(report.polar.nullsDeg).toEqual([180])

    await tool(request, 'equipment_remove_profile', { id: 'SM58' }, 400)
  })

  test('a profile is added, read, listed and removed', async ({ request }) => {
    const name = `E2E Stage Mic ${RUN}`
    const added = (
      await tool(request, 'equipment_add_profile', {
        kind: 'mic',
        name,
        purpose: 'stage',
        micType: 'dynamic',
        polarPatterns: ['supercardioid'],
      })
    ).data
    const { id } = added.profile
    expect(id).toBe(`e2e-stage-mic-${RUN}`)
    expect(added.missingFields).toContain('frequencyResponse')

    const read = (await tool(request, 'equipment_get_profile', { id: name }))
      .data
    expect(read).toMatchObject({ id, kind: 'mic', micType: 'dynamic' })
    expect(read.builtIn).toBeUndefined()

    const listed = (
      await tool(request, 'equipment_list_profiles', {
        kind: 'mic',
      })
    ).data as Array<{ id: string; builtIn: boolean }>
    expect(listed).toContainEqual(
      expect.objectContaining({ id, builtIn: false }),
    )

    // Speaker fields on a mic are refused.
    await tool(
      request,
      'equipment_add_profile',
      { kind: 'mic', name, weightKg: 3 },
      400,
    )

    expect(
      (await tool(request, 'equipment_remove_profile', { id })).data,
    ).toEqual({ removed: id, builtInRestored: false })
    await tool(request, 'equipment_get_profile', { id }, 400)
  })

  test('a calibration comes from pasted text and from an uploaded .zip', async ({
    request,
  }) => {
    const added = (
      await tool(request, 'equipment_add_profile', {
        kind: 'mic',
        name: measurementMic,
        purpose: 'measurement',
      })
    ).data
    measurementId = added.profile.id
    expect(added.calibrationOffer.hint).toContain(
      'equipment_import_calibration',
    )

    const pasted = (
      await tool(request, 'equipment_import_calibration', {
        micId: measurementId,
        text: UMIK_CAL,
        fileName: '7023456.cal',
      })
    ).data
    expect(pasted.calibration).toMatchObject({
      type: 'per-unit',
      serial: '7023456',
      sensitivityFactorDb: -1.378,
      points: 9,
      minHz: 10,
      maxHz: 20000,
      hasPhase: false,
    })

    const upload = await request.post(
      `/api/mixing/equipment/${measurementId}/calibration?name=umik.zip&orientationDeg=90`,
      {
        data: await calibrationZip(),
        headers: { 'Content-Type': 'application/octet-stream' },
      },
    )
    expect(upload.status(), await upload.text()).toBe(200)
    const { calibration } = (await upload.json()).data
    expect(calibration.member).toBe('7023456/7023456_90deg.txt')
    expect(calibration.orientationDeg).toBe(90)
    expect(calibration.maxDeviationDb).toBe(4)

    const profile = (
      await tool(request, 'equipment_get_profile', {
        id: measurementId,
      })
    ).data
    expect(profile.calibration.member).toBe('7023456/7023456_90deg.txt')

    // A table that is not a calibration is refused.
    const absurd = await tool(
      request,
      'equipment_import_calibration',
      {
        micId: measurementId,
        text: [20, 50, 100, 200, 500, 1000, 5000, 10000, 20000]
          .map((hz) => `${hz} ${hz === 1000 ? 40 : 0}`)
          .join('\n'),
      },
      400,
    )
    expect(absurd.error).toContain('not plausible')
  })

  test("an uploaded .csv curve becomes a built-in mic's saved copy until removed", async ({
    request,
  }) => {
    const upload = await request.post(
      '/api/mixing/equipment/e609/response?name=e609.csv&curveSource=E2E%20measurement',
      {
        data: Buffer.from(SPL_CSV),
        headers: { 'Content-Type': 'application/octet-stream' },
      },
    )
    expect(upload.status(), await upload.text()).toBe(200)
    const { profile, curve, report } = (await upload.json()).data
    expect(profile).toMatchObject({ id: 'sennheiser-e609-silver' })
    expect(profile.builtIn).toBeUndefined()
    expect(curve.source).toBe('E2E measurement')
    expect(curve.points).toContainEqual([50, -10])
    expect(curve.points).toContainEqual([5000, 5.5])
    expect(report.response.compensationEq.length).toBeGreaterThan(0)

    const removed = (
      await tool(request, 'equipment_remove_profile', {
        id: 'e609',
      })
    ).data
    expect(removed).toEqual({
      removed: 'sennheiser-e609-silver',
      builtInRestored: true,
    })
    const restored = (
      await tool(request, 'equipment_get_profile', {
        id: 'e609',
      })
    ).data
    expect(restored.builtIn).toBe(true)
    expect(restored.frequencyResponse.source).toContain('Sennheiser')
  })

  test('links that are not https, private, or too large are refused', async ({
    request,
  }) => {
    const micId = measurementId
    const http = await tool(
      request,
      'equipment_import_calibration',
      { micId, source: 'http://example.com/ecm8000.zip' },
      400,
    )
    expect(http.error).toContain('https://')

    const privateLink = await tool(
      request,
      'equipment_import_calibration',
      { micId, source: 'https://10.0.0.1/ecm8000.zip' },
      400,
    )
    expect(privateLink.error).toContain('private network')

    const tooLong = await tool(
      request,
      'equipment_import_calibration',
      { micId, text: '20 0\n'.repeat(500_000) },
      400,
    )
    expect(tooLong.error).toContain('2 MB')

    const tooBig = await request.post(
      `/api/mixing/equipment/${micId}/calibration?name=big.txt`,
      {
        data: Buffer.alloc(21 * 1024 * 1024, 0x20),
        headers: { 'Content-Type': 'application/octet-stream' },
      },
    )
    expect(tooBig.status()).toBe(413)

    const wrongType = await request.post(
      `/api/mixing/equipment/${micId}/calibration?name=calibration.exe`,
      { data: Buffer.from(UMIK_CAL) },
    )
    expect(wrongType.status()).toBe(400)
  })

  test('a file path is read only for an administrator or an agent on this computer, never a network share', async ({
    request,
  }) => {
    const micId = 'ecm8000'
    const missing = '/no/such/folder/umik.cal'
    // A person with setup rights, signed in on a phone: uploads, never reads the PC's files.
    const created = await request.post('/api/users', {
      data: {
        name: `E2E equipment setup ${RUN}`,
        permissions: ['mixing.view', 'mixing.setup'],
      },
    })
    expect(created.status()).toBe(201)
    const { user, token } = (await created.json()).data as {
      user: { id: number }
      token: string
    }
    const person = await playwrightRequest.newContext({
      baseURL: test.info().project.use.baseURL,
      storageState: { cookies: [], origins: [] },
      extraHTTPHeaders: { 'X-User-Auth': token },
    })
    const agentToken = (
      await (await request.get('/api/mixing/agents/connection')).json()
    ).data.token as string
    const agent = await playwrightRequest.newContext({
      baseURL: test.info().project.use.baseURL,
      storageState: { cookies: [], origins: [] },
      extraHTTPHeaders: {
        Authorization: `Bearer ${agentToken}`,
        'X-Church-Hub-Agent': 'claude-code',
      },
    })
    try {
      for (const tool of [
        'equipment_import_calibration',
        'equipment_import_mic_response',
      ]) {
        const refused = await person.post(`/api/mixing/tools/${tool}`, {
          data: { micId, source: missing },
        })
        expect(refused.status(), tool).toBe(403)
        expect((await refused.json()).error).toContain('upload it instead')
      }
      // The person's text and links still go through the permission.
      const pasted = await person.post(
        '/api/mixing/tools/equipment_import_calibration',
        { data: { micId, source: 'http://example.com/umik.cal' } },
      )
      expect(pasted.status()).toBe(400)

      // An agent on this computer may give a path: it is looked for.
      const looked = await agent.post(
        '/api/mixing/tools/equipment_import_calibration',
        { data: { micId, source: missing } },
      )
      expect(looked.status()).toBe(400)
      expect((await looked.json()).error).toContain('File not found')

      for (const share of [
        '\\\\fileserver\\share\\umik.cal',
        '//fileserver/share/umik.cal',
        '\\\\?\\C:\\umik.cal',
        '\\\\.\\pipe\\umik.cal',
      ]) {
        const res = await tool(
          request,
          'equipment_import_calibration',
          { micId, source: share },
          400,
        )
        expect(res.error, share).toContain('network or device path')
      }
    } finally {
      await person.dispose()
      await agent.dispose()
      await request.delete(`/api/users/${user.id}`)
    }
  })

  test('view rights read the equipment but never import or change it', async () => {
    const viewer = await anonymous()
    try {
      for (const [name, input] of [
        ['equipment_mic_library', {}],
        ['equipment_list_profiles', {}],
        ['equipment_get_profile', { id: 'SM58' }],
        ['equipment_mic_response', { id: 'SM58' }],
      ] as const) {
        const res = await viewer.post(`/api/mixing/tools/${name}`, {
          data: input,
        })
        expect(res.status(), name).toBe(200)
      }
      for (const [name, input] of [
        ['equipment_import_calibration', { micId: 'ecm8000', text: UMIK_CAL }],
        ['equipment_import_mic_response', { micId: 'SM58', text: SPL_CSV }],
        ['equipment_add_profile', { kind: 'mic', name: `E2E viewer ${RUN}` }],
        ['equipment_remove_profile', { id: 'SM58' }],
      ] as const) {
        const res = await viewer.post(`/api/mixing/tools/${name}`, {
          data: input,
        })
        expect(res.status(), name).toBe(403)
      }
      const upload = await viewer.post(
        '/api/mixing/equipment/ecm8000/calibration?name=umik.cal',
        { data: Buffer.from(UMIK_CAL) },
      )
      expect(upload.status()).toBe(403)
    } finally {
      await viewer.dispose()
    }
  })
})
