import { isLinuxFirewallOn } from '../../../server/src/service/lan-access/isLinuxFirewallOn'

/**
 * Run by lan-access-firewall.api.spec.ts in a process of its own, with a
 * stand-in systemctl on its PATH and ufw's settings file as its argument:
 * prints whether the server finds a firewall on (true or false).
 */
process.stdout.write(
  `reading=${JSON.stringify(await isLinuxFirewallOn(process.argv[2]))}\n`,
)
