import type { NetworkInterfaceInfo } from 'node:os'

/** Names VPN clients give their adapters, wherever they stand in the name. */
const VPN_NAME =
  /vpn|wireguard|tailscale|zerotier|hamachi|nordlynx|proton|warp|wintun|tap-windows|^(wg|tun|tap|utun|ppp|ipsec|zt|feth\d)/i

/**
 * Names containers and virtual machines give theirs. Not every bridge: a
 * church's own can be "br-lan" or "bridge0", and Hyper-V puts the PC's real
 * card behind "vEthernet (…)" (isHyperVInternal).
 */
const VIRTUAL_MACHINE_NAME =
  /virtualbox|vmware|parallels|^(docker|podman|lxcbr|lxdbr|incusbr|waydroid|cni|veth(?!ernet)|virbr|vmnet|vboxnet|vnic\d|bridge\d{3}|br-[0-9a-f]{12}$)/i

/**
 * Hardware addresses of adapters that are no network card: OpenVPN's TAP,
 * VirtualBox's host-only one, Cisco AnyConnect, Fortinet and GlobalProtect.
 */
const VIRTUAL_MAC =
  /^(00:ff:|0a:00:27:|00:05:9a:3c:7a:00|00:09:0f:|02:50:41:00:00:01)/i

/** WireGuard, Tailscale and other tunnels have no hardware address. */
const NO_MAC = '00:00:00:00:00:00'

/** A second address on a card, as Linux names it ("eth0:1"): given no MAC. */
const ADDRESS_ALIAS = /:\d+$/

/**
 * A Hyper-V switch that stays inside the PC (WSL's, the default one, in any
 * language) has a MAC of Hyper-V's own; an external one keeps the card's.
 */
function isHyperVInternal(name: string, mac: string): boolean {
  return /^vethernet/i.test(name) && /^00:15:5d:/i.test(mac)
}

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
    VPN_NAME.test(name) ||
    VIRTUAL_MACHINE_NAME.test(name) ||
    VIRTUAL_MAC.test(mac) ||
    (mac === NO_MAC && !ADDRESS_ALIAS.test(name)) ||
    isHyperVInternal(name, mac) ||
    // A network of one computer: a point-to-point tunnel.
    netmask === '255.255.255.255' ||
    isOverlayAddress(address)
  return isVirtual ? 1 : 0
}
