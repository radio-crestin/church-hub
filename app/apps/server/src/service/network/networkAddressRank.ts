import type { NetworkInterfaceInfo } from 'node:os'

/** Names VPN clients, containers and virtual machines give their adapters. */
const VIRTUAL_NAME =
  /vpn|wireguard|tailscale|zerotier|hamachi|nordlynx|proton|warp|wintun|tap-windows|^(wg|tun|tap|utun|ppp|ipsec|zt|docker|br-|veth|virbr|vmnet|vboxnet|bridge\d)|virtualbox|vmware|\((wsl|default switch|nat)\b/i

/**
 * Hardware addresses no network card has: none at all (WireGuard, Tailscale
 * and other tunnels), OpenVPN's TAP adapter, VirtualBox's host-only one.
 */
const VIRTUAL_MAC = /^(00:00:00:00:00:00|00:ff:|0a:00:27:)/i

/** 100.64.0.0/10: Tailscale's addresses, and other overlay networks'. */
function isOverlayAddress(address: string): boolean {
  const [first, second] = address.split('.').map(Number)
  return first === 100 && second !== undefined && second >= 64 && second < 128
}

/** How likely a phone on the church network reaches an address: lowest first. */
export function networkAddressRank(
  name: string,
  { address, mac, netmask }: NetworkInterfaceInfo,
): number {
  // The address a computer gives itself when no network answered.
  if (address.startsWith('169.254.')) return 2
  const isVirtual =
    VIRTUAL_NAME.test(name) ||
    VIRTUAL_MAC.test(mac) ||
    // A network of one computer: a point-to-point tunnel.
    netmask === '255.255.255.255' ||
    isOverlayAddress(address)
  return isVirtual ? 1 : 0
}
