import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import {
  type Adapter,
  CHURCH_ETHERNET,
  COMPUTERS,
  networkInterfacesOf,
  SELF_ASSIGNED,
  WIREGUARD,
} from './helpers/network-adapters'
import { setRemoteAccess } from './helpers/set-remote-access'

/**
 * The address other devices are given for this computer (CH-352). With a VPN
 * or a virtual adapter and the church network both up, it is the church
 * network's in every link, whatever order the operating system lists them
 * in: on the Adunare PC the phone code led to its WireGuard address. With
 * only a VPN, the VPN's. The computer's adapters are stand-ins, changed
 * while its server runs (network-adapters.preload.ts).
 */

const PRELOAD = fileURLToPath(
  new URL('./helpers/network-adapters.preload.ts', import.meta.url),
)

const server = new ExtraServer()
let api: APIRequestContext
let userId: number

const adaptersFile = () => join(server.dataDir, 'network-adapters.json')

/** The computer's adapters from now on, in the order its OS lists them. */
const connect = (...adapters: Adapter[]) =>
  writeFileSync(adaptersFile(), JSON.stringify(networkInterfacesOf(adapters)))

async function dataOf<T>(path: string): Promise<T> {
  const res = await api.get(path)
  expect(res.ok(), `${path}: ${res.status()}`).toBe(true)
  return (await res.json()).data
}

/** The addresses offered to other devices, the default one first. */
const offered = async () =>
  (await dataOf<{ address: string }[]>('/api/network/interfaces')).map(
    ({ address }) => address,
  )

/** The host in every link or address the app makes by itself for another device. */
async function defaultAddresses() {
  const made = await api.post('/api/access-links', {
    data: { userId, networkOnly: true },
  })
  expect(made.ok(), await made.text()).toBe(true)
  const link = (await made.json()).data as { url: string }
  const screens = await dataOf<{ network: { addresses: string[] } }>(
    '/api/screen-links/endpoints',
  )
  const stream = await dataOf<{ ingest: { lan: string | null } }>(
    '/api/livestream/source/config',
  )
  const lineCheck = await api.post('/api/mixing/tools/signal_phone_start', {
    data: { steps: [{ label: 'Pulpit' }] },
  })
  expect(lineCheck.ok(), await lineCheck.text()).toBe(true)
  const { urls } = (await lineCheck.json()).data as { urls: string[] }
  const hostOf = (url: string | null | undefined) =>
    url ? new URL(url).hostname : null
  return {
    phoneCode: (await offered())[0] ?? null,
    accessLink: hostOf(link.url),
    screenAndChatLinks: screens.network.addresses[0] ?? null,
    lineCheckPage: hostOf(urls[0]),
    obsStream: hostOf(stream.ingest.lan),
  }
}

/** Every default at `address`. */
const allAt = (address: string) => ({
  phoneCode: address,
  accessLink: address,
  screenAndChatLinks: address,
  lineCheckPage: address,
  obsStream: address,
})

test.describe('The address other devices get for this computer', () => {
  test.beforeAll(async () => {
    connect(CHURCH_ETHERNET)
    await server.start(
      { NETWORK_ADAPTERS_FILE: adaptersFile() },
      { preload: PRELOAD },
    )
    api = await server.adminRequest()
    userId = (await dataOf<{ id: number }[]>('/api/users'))[0]!.id
    const relay = await api.put('/api/livestream/source/config', {
      data: { source: 'obs-relay' },
    })
    expect(relay.ok(), await relay.text()).toBe(true)
  })

  test.afterAll(async () => {
    await api?.dispose()
    await server.dispose()
  })

  for (const [system, { church, others }] of Object.entries(COMPUTERS)) {
    test(`${system}: the church network comes before every VPN and virtual adapter, in any order`, async () => {
      const wrong = new Set<string>()
      const expectFirst = async (network: Adapter, listed: Adapter[]) => {
        connect(...listed)
        const addresses = await offered()
        // The others stay in the list, to pick by hand.
        expect([...addresses].sort()).toEqual(
          listed.map(({ address }) => address).sort(),
        )
        const first = listed.find(({ address }) => address === addresses[0])!
        if (first !== network) wrong.add(`${first.name} over ${network.name}`)
      }
      for (const network of church) {
        for (const other of others) {
          await expectFirst(network, [other, network])
          await expectFirst(network, [network, other])
        }
        await expectFirst(network, [...others, network])
        await expectFirst(network, [network, ...others])
      }
      expect([...wrong]).toEqual([])
    })
  }

  test('every link made by default uses it: the church network over a VPN, else the VPN, else as with no network', async () => {
    const cases: [string, Adapter[], object][] = [
      [
        'the VPN listed first',
        [WIREGUARD, CHURCH_ETHERNET],
        allAt(CHURCH_ETHERNET.address),
      ],
      [
        'the church network listed first',
        [CHURCH_ETHERNET, WIREGUARD],
        allAt(CHURCH_ETHERNET.address),
      ],
      ['only a VPN', [WIREGUARD], allAt(WIREGUARD.address)],
      [
        'a VPN, and a cable no network answered on',
        [SELF_ASSIGNED, WIREGUARD],
        allAt(WIREGUARD.address),
      ],
      [
        'no network',
        [],
        {
          phoneCode: null,
          accessLink: 'localhost',
          screenAndChatLinks: null,
          lineCheckPage: null,
          obsStream: null,
        },
      ],
    ]
    for (const [name, adapters, expected] of cases) {
      await test.step(name, async () => {
        connect(...adapters)
        expect(await defaultAddresses()).toEqual(expected)
      })
    }
  })

  test('Settings › Phones: the code opens the church network; the VPN can be picked by hand, and is the one with no other', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      baseURL: server.baseURL,
      storageState: await api.storageState(),
    })
    const page = await context.newPage()
    await setAppLanguage(page, 'en')
    // The desktop shell tells the window its server's port.
    await page.addInitScript((serverPort) => {
      window.__serverConfig = { serverPort }
    }, server.port)
    const code = page.getByTestId('pairing-qr')
    const leadsTo = (host: string) =>
      expect(code).toHaveAttribute(
        'data-url',
        new RegExp(`^http://${host}:${server.port}/open-link#t=cod_`),
      )
    const choice = ({ name, address }: Adapter) => `${name} - ${address}`

    await test.step('the VPN listed first: a phone tries the church network’s address first', async () => {
      connect(WIREGUARD, CHURCH_ETHERNET)
      await setRemoteAccess(api, true)
      await page.goto('/settings/phones')
      const ways = async () =>
        new URLSearchParams(
          new URL((await code.getAttribute('data-url')) ?? '').hash.slice(1),
        ).get('at')
      await expect(code).toBeVisible()
      expect(await ways()).toBe(
        `${CHURCH_ETHERNET.address},${WIREGUARD.address}:${server.port}`,
      )
    })

    await test.step('with access from anywhere off, the code is the church network’s own', async () => {
      await setRemoteAccess(api, false)
      await page.reload()
      await leadsTo(CHURCH_ETHERNET.address)
    })

    await test.step('the VPN picked by hand', async () => {
      await page.getByText(choice(CHURCH_ETHERNET)).click()
      await page.getByRole('option', { name: choice(WIREGUARD) }).click()
      await leadsTo(WIREGUARD.address)
    })

    await test.step('only a VPN: its address', async () => {
      connect(WIREGUARD)
      await page.reload()
      await leadsTo(WIREGUARD.address)
    })

    await test.step('no network: no code that leads nowhere', async () => {
      connect()
      await page.reload()
      await expect(page.getByTestId('pairing-code-kind')).toBeVisible()
      await expect(code).toHaveCount(0)
      await expect(page.getByText('Network connection')).toHaveCount(0)
    })
    await context.close()
  })
})
