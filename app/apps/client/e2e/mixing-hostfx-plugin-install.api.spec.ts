import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'
import JSZip from 'jszip'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Installing plug-ins from the app (CH-295): an administrator uploads a
 * .vst3 or .clap file, or a .zip of bundles, into Church Hub's own plug-in
 * folder; the scan finds them (the fake engine lists the bundles in its
 * folders without running them), they show as removable and uninstall.
 * A plug-in a chain plays is never replaced or removed under it; one
 * installed some other way (a folder an administrator added) is never
 * deleted. Refused: a viewer, a file that isn't a plug-in, a damaged or
 * empty .zip, a folder that isn't one, and everything while installed
 * plug-ins are off. Every refusal says itself in the person's words.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

const INSTALL = '/api/mixing/hostfx/plugins/install'
const SLOT = { kind: 'insert', channel: 1, name: 'Vox Chain' }
const SLOT_ID = 'vox-chain'

interface Catalog {
  plugins: { id: string; name: string; format: string; removable?: true }[]
  folders: { path: string; own?: true; standard: boolean }[]
}

interface Install {
  installed: { path: string; plugins: { id: string; name: string }[] }[]
}

interface Refusal {
  error: string
  data?: { text?: { key: string; params?: Record<string, unknown> } }
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object,
  status = 200,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(status)
  const body = await res.json()
  return (status === 200 ? body.data : body) as T
}

async function upload<T>(
  request: APIRequestContext,
  name: string,
  body: Buffer,
  status = 200,
): Promise<T> {
  const res = await request.post(
    `${INSTALL}?name=${encodeURIComponent(name)}`,
    { data: body, headers: { 'Content-Type': 'application/octet-stream' } },
  )
  expect(res.status(), `${name}: ${await res.text()}`).toBe(status)
  const answer = await res.json()
  return (status === 200 ? answer.data : answer) as T
}

const catalog = (request: APIRequestContext) =>
  tool<Catalog>(request, 'host_fx_plugins', {})

async function zip(files: Record<string, string>): Promise<Buffer> {
  const archive = new JSZip()
  for (const [path, text] of Object.entries(files)) archive.file(path, text)
  return archive.generateAsync({ type: 'nodebuffer' })
}

/** A request from this computer with no credentials: view rights only. */
function viewer() {
  return playwrightRequest.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
  })
}

/** Removes every plug-in installed from Church Hub and every folder added, so the next spec on this server finds none. */
async function cleanUp(request: APIRequestContext) {
  const view = await catalog(request)
  for (const plugin of view.plugins.filter((p) => p.removable)) {
    await tool(request, 'host_fx_plugins', { uninstall: plugin.id })
  }
  for (const folder of view.folders.filter((f) => !f.own && !f.standard)) {
    await tool(request, 'host_fx_plugin_folders', { remove: folder.path })
  }
}

test.describe('Mixing: installing Host FX plug-ins from the app', () => {
  test.beforeAll(async ({ request }) => {
    await tool(request, 'host_fx_settings', { pluginsAllowed: true })
    await cleanUp(request)
  })

  test.afterAll(async ({ request }) => {
    await tool(request, 'host_fx_settings', { pluginsAllowed: true })
    await cleanUp(request)
    await tool(request, 'host_fx_settings', { pluginsAllowed: false })
  })

  test('a .vst3 file and a .zip of bundles install into Church Hub’s own folder, show as removable, and uninstall', async ({
    request,
  }) => {
    const single = await upload<Install>(
      request,
      'E2E Gain.vst3',
      Buffer.from('a single-file VST3, as on Windows'),
    )
    expect(single.installed).toHaveLength(1)
    expect(single.installed[0]?.plugins.map((p) => p.id)).toEqual([
      'vst3:E2E Gain',
    ])

    // A macOS or Linux bundle is a folder: it comes zipped, with the
    // Finder's __MACOSX copies left out.
    const bundles = await upload<Install>(
      request,
      'plugins.zip',
      await zip({
        'E2E Clap.clap/Contents/Info.plist': 'clap',
        'release/E2E Echo.vst3/Contents/Resources/moduleinfo.json': '{}',
        '__MACOSX/E2E Clap.clap/._Info.plist': 'finder',
        'README.txt': 'not a plug-in',
      }),
    )
    expect(
      bundles.installed.flatMap((b) => b.plugins.map((p) => p.id)).sort(),
    ).toEqual(['clap:E2E Clap', 'vst3:E2E Echo'])

    const view = await catalog(request)
    expect(
      view.plugins
        .filter((p) => p.removable)
        .map((p) => p.id)
        .sort(),
    ).toEqual(['clap:E2E Clap', 'vst3:E2E Echo', 'vst3:E2E Gain'])
    // Each bundle went into Church Hub's own folder, the one the scan marks `own`.
    const own = view.folders.find((f) => f.own)?.path ?? ''
    expect(single.installed[0]?.path).toBe(join(own, 'E2E Gain.vst3'))

    // The effects browser lists them like any installed plug-in.
    const effects = await tool<{ installed: { plugins: { id: string }[] } }>(
      request,
      'host_fx_effects',
      {},
    )
    expect(effects.installed.plugins.map((p) => p.id)).toContain(
      'vst3:E2E Gain',
    )

    // Installing the same file again replaces it.
    await upload<Install>(request, 'E2E Gain.vst3', Buffer.from('v2'))
    expect(
      (await catalog(request)).plugins.filter((p) => p.id === 'vst3:E2E Gain'),
    ).toHaveLength(1)

    const left = await tool<Catalog>(request, 'host_fx_plugins', {
      uninstall: 'vst3:E2E Gain',
    })
    expect(left.plugins.map((p) => p.id)).not.toContain('vst3:E2E Gain')
    expect(left.plugins.map((p) => p.id)).toContain('vst3:E2E Echo')
  })

  test('a plug-in a chain plays is neither replaced nor removed under it', async ({
    request,
  }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await upload(request, 'E2E Gain.vst3', Buffer.from('gain'))
    await tool(request, 'host_fx_routing_apply', SLOT)
    try {
      await tool(request, 'host_fx_add', {
        slotId: SLOT_ID,
        effect: 'vst3:E2E Gain',
      })
      const replaced = await upload<Refusal>(
        request,
        'E2E Gain.vst3',
        Buffer.from('gain v2'),
        409,
      )
      expect(replaced.data?.text).toEqual({
        key: 'busy.pluginPlaying',
        params: { name: 'E2E Gain' },
      })
      const removed = await tool<Refusal>(
        request,
        'host_fx_plugins',
        { uninstall: 'vst3:E2E Gain' },
        409,
      )
      expect(removed.data?.text?.key).toBe('busy.pluginPlaying')
    } finally {
      await tool(request, 'host_fx_routing_remove', { slotId: SLOT_ID })
      await request.post('/api/mixing/disconnect')
    }
    // Out of the chain, it goes.
    await tool(request, 'host_fx_plugins', { uninstall: 'vst3:E2E Gain' })
  })

  test('a folder an administrator adds is searched, and its plug-ins are never deleted from the app', async ({
    request,
  }) => {
    const folder = test.info().outputPath('vendor-plugins')
    mkdirSync(join(folder, 'Vendor Verb.vst3', 'Contents'), { recursive: true })

    const added = await tool<Catalog>(request, 'host_fx_plugin_folders', {
      add: folder,
    })
    expect(added.folders.map((f) => f.path)).toContain(folder)
    const verb = added.plugins.find((p) => p.id === 'vst3:Vendor Verb')
    expect(verb).toBeTruthy()
    expect(verb?.removable).toBeUndefined()

    const notOurs = await tool<Refusal>(
      request,
      'host_fx_plugins',
      { uninstall: 'vst3:Vendor Verb' },
      400,
    )
    expect(notOurs.data?.text).toEqual({
      key: 'refused.pluginNotOurs',
      params: { name: 'Vendor Verb' },
    })

    const notAFolder = await tool<Refusal>(
      request,
      'host_fx_plugin_folders',
      { add: 'relative/plugins' },
      400,
    )
    expect(notAFolder.data?.text?.key).toBe('refused.pluginFolder')

    const removed = await tool<Catalog>(request, 'host_fx_plugin_folders', {
      remove: folder,
    })
    expect(removed.folders.map((f) => f.path)).not.toContain(folder)
    expect(removed.plugins.map((p) => p.id)).not.toContain('vst3:Vendor Verb')
  })

  test('what isn’t a plug-in is refused in the person’s words', async ({
    request,
  }) => {
    const notPlugin = await upload<Refusal>(
      request,
      'notes.txt',
      Buffer.from('hello'),
      400,
    )
    expect(notPlugin.data?.text).toEqual({
      key: 'refused.pluginFile',
      params: { name: 'notes.txt' },
    })
    const empty = await upload<Refusal>(
      request,
      'Empty.vst3',
      Buffer.alloc(0),
      400,
    )
    expect(empty.data?.text?.key).toBe('refused.pluginFile')
    const damaged = await upload<Refusal>(
      request,
      'damaged.zip',
      Buffer.from('PK not really a zip'),
      400,
    )
    expect(damaged.data?.text?.key).toBe('refused.pluginZip')
    const nothing = await upload<Refusal>(
      request,
      'docs.zip',
      await zip({ 'README.txt': 'docs', '__MACOSX/Gain.vst3/x': 'finder' }),
      400,
    )
    expect(nothing.data?.text?.key).toBe('refused.pluginZipEmpty')

    // A path out of the folder stays in it: the bundle lands in Church Hub's own folder.
    const own = (await catalog(request)).folders.find((f) => f.own)?.path
    const escaped = await upload<Install>(
      request,
      'escape.zip',
      await zip({ '../../Escape.vst3/Contents/x': 'out' }),
    )
    expect(escaped.installed.map((b) => b.path)).toEqual([
      join(own ?? '', 'Escape.vst3'),
    ])
    await tool(request, 'host_fx_plugins', { uninstall: 'vst3:Escape' })
  })

  test('only an administrator installs, and only while installed plug-ins are allowed', async ({
    request,
  }) => {
    const view = await viewer()
    try {
      await upload(view, 'E2E Gain.vst3', Buffer.from('gain'), 403)
      await tool(view, 'host_fx_plugin_folders', { add: '/tmp' }, 403)
      await tool(view, 'host_fx_plugins', { uninstall: 'vst3:E2E Echo' }, 403)
    } finally {
      await view.dispose()
    }

    await tool(request, 'host_fx_settings', { pluginsAllowed: false })
    const off = await upload<Refusal>(
      request,
      'E2E Gain.vst3',
      Buffer.from('gain'),
      400,
    )
    expect(off.data?.text?.key).toBe('refused.pluginsOff')
    await tool(request, 'host_fx_plugin_folders', { add: '/tmp' }, 400)
    await tool(request, 'host_fx_settings', { pluginsAllowed: true })
  })
})
