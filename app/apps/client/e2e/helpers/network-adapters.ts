import type { NetworkInterfaceInfo } from 'node:os'

/** One IPv4 adapter, as Node lists it on that operating system. */
export interface Adapter {
  name: string
  address: string
  mac: string
  netmask: string
}

const adapter = (
  name: string,
  address: string,
  mac: string,
  netmask = '255.255.255.0',
): Adapter => ({ name, address, mac, netmask })

const NO_MAC = '00:00:00:00:00:00'
const ONE_ADDRESS = '255.255.255.255'

/** The Adunare PC's two: its church network, and its WireGuard VPN. */
export const CHURCH_ETHERNET = adapter(
  'Ethernet',
  '10.4.101.2',
  'd8:bb:c1:4e:20:7a',
)
export const WIREGUARD = adapter('adunare', '10.4.102.2', NO_MAC)

/** What the operating system gives an adapter no network answered. */
export const SELF_ASSIGNED = adapter(
  'Ethernet',
  '169.254.83.107',
  'd8:bb:c1:4e:20:7a',
  '255.255.0.0',
)

/** The adapters one computer may have at the same time, per operating system. */
interface Computer {
  /** Each holds the church network's address: a network card, or a bridge over it. */
  church: Adapter[]
  /** VPNs, containers and virtual machines: no phone reaches these. */
  others: Adapter[]
}

export const COMPUTERS: Record<'Windows' | 'macOS' | 'Linux', Computer> = {
  Windows: {
    church: [
      CHURCH_ETHERNET,
      adapter('Wi-Fi', '192.168.1.34', '3c:58:c2:7f:11:09'),
      adapter('Conexiune la rețea locală', '192.168.0.7', '00:1b:21:3a:5c:44'),
      // Hyper-V's external switch takes over the card's address and MAC.
      adapter(
        'vEthernet (External Switch)',
        '192.168.1.40',
        'd8:bb:c1:4e:20:7a',
      ),
      // A church network on 172.16.0.0/12, which Docker and Hyper-V use too.
      adapter('Ethernet 2', '172.20.4.15', 'a0:36:9f:12:cd:e1', '255.255.0.0'),
    ],
    others: [
      WIREGUARD,
      adapter('Tailscale', '100.101.12.7', NO_MAC, ONE_ADDRESS),
      adapter(
        'ZeroTier One [8056c2e21c000001]',
        '10.147.17.52',
        '2a:91:5c:0e:44:d1',
      ),
      // OpenVPN's TAP adapter, under the name Windows gave it.
      adapter('Ethernet 3', '10.8.0.6', '00:ff:7a:31:0c:9e', '255.255.255.252'),
      adapter('OpenVPN Data Channel Offload', '10.8.0.10', NO_MAC),
      // Cisco AnyConnect: an "Ethernet N" too, always with this MAC.
      adapter('Ethernet 4', '10.60.3.21', '00:05:9a:3c:7a:00'),
      adapter('Radmin VPN', '26.114.8.90', '02:50:f2:00:00:01', '255.0.0.0'),
      // A VPN made in Windows' own settings, named by the user.
      adapter('Birou', '10.20.0.15', NO_MAC, ONE_ADDRESS),
      adapter(
        'vEthernet (WSL (Hyper-V firewall))',
        '172.28.112.1',
        '00:15:5d:a1:02:03',
        '255.255.240.0',
      ),
      adapter(
        'vEthernet (Default Switch)',
        '172.17.208.1',
        '00:15:5d:44:10:9b',
        '255.255.240.0',
      ),
      // The same switch on a German Windows.
      adapter(
        'vEthernet (Standardswitch)',
        '172.29.96.1',
        '00:15:5d:0e:77:21',
        '255.255.240.0',
      ),
      adapter('vEthernet (DockerNAT)', '10.0.75.1', '00:15:5d:01:65:0a'),
      adapter(
        'VMware Network Adapter VMnet8',
        '192.168.137.1',
        '00:50:56:c0:00:08',
      ),
      // VirtualBox's host-only adapter, renamed by Windows.
      adapter('Ethernet 5', '192.168.56.1', '0a:00:27:00:00:0f'),
    ],
  },
  macOS: {
    church: [
      adapter('en0', '192.168.1.34', 'a4:83:e7:2b:90:1c'),
      adapter('en7', '10.0.0.12', '00:e0:4c:68:02:11'),
    ],
    others: [
      adapter('utun4', '10.4.102.3', NO_MAC),
      adapter('utun6', '100.88.20.4', NO_MAC, ONE_ADDRESS),
      // ZeroTier on a Mac.
      adapter('feth2817', '10.147.17.60', '66:65:74:68:28:17'),
      adapter('ppp0', '10.20.0.16', NO_MAC, '255.0.0.0'),
      adapter('bridge100', '192.168.64.1', 'a6:83:e7:f0:12:64'),
      adapter('vmnet8', '172.16.88.1', '00:50:56:c0:00:08'),
    ],
  },
  Linux: {
    church: [
      adapter('eth0', '192.168.1.34', '3c:52:82:11:a2:33'),
      adapter('enp3s0', '172.16.5.20', '70:85:c2:55:09:fe', '255.255.0.0'),
      adapter('wlp2s0', '10.0.0.12', '94:65:9c:3d:71:08'),
      // Bridges a computer that runs virtual machines puts over its card.
      adapter('br0', '192.168.1.41', '3c:52:82:11:a2:33'),
      adapter('br-lan', '192.168.1.42', '3c:52:82:11:a2:33'),
    ],
    others: [
      adapter('wg0', '10.4.102.3', NO_MAC),
      adapter('adunare', '10.4.102.4', NO_MAC),
      adapter('tailscale0', '100.88.20.4', NO_MAC, ONE_ADDRESS),
      adapter('ztly5t3kqz', '10.147.17.61', '2a:4e:19:33:7b:10'),
      adapter('tun0', '10.8.0.6', NO_MAC),
      adapter('tap0', '10.8.1.6', '6e:aa:01:22:33:44'),
      adapter('docker0', '172.17.0.1', '02:42:9d:10:3a:77', '255.255.0.0'),
      adapter(
        'br-5f2c1a9be034',
        '172.18.0.1',
        '02:42:6b:91:c0:0e',
        '255.255.0.0',
      ),
      adapter('virbr0', '192.168.122.1', '52:54:00:4b:12:9c'),
      adapter('vboxnet0', '192.168.56.1', '0a:00:27:00:00:00'),
      adapter('podman0', '10.88.0.1', '8e:1f:6a:02:bb:43', '255.255.0.0'),
      adapter('lxdbr0', '10.151.32.1', '00:16:3e:5a:90:1d'),
      adapter('lxcbr0', '10.0.3.1', '00:16:3e:00:00:00'),
      adapter('waydroid0', '192.168.240.1', '00:16:3e:00:00:01'),
    ],
  },
}

/** `adapters` as os.networkInterfaces() lists them, in that order, after the loopback. */
export function networkInterfacesOf(
  adapters: Adapter[],
): Record<string, NetworkInterfaceInfo[]> {
  const info = (
    { address, mac, netmask }: Omit<Adapter, 'name'>,
    internal: boolean,
  ): NetworkInterfaceInfo => ({
    address,
    netmask,
    mac,
    internal,
    family: 'IPv4',
    cidr: null,
  })
  const loopback = info(
    { address: '127.0.0.1', mac: NO_MAC, netmask: '255.0.0.0' },
    true,
  )
  return {
    lo: [loopback],
    ...Object.fromEntries(
      adapters.map((found) => [found.name, [info(found, false)]]),
    ),
  }
}
