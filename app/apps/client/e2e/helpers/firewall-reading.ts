import { isFirewallBlocking } from '../../../server/src/service/lan-access/isFirewallBlocking'

/**
 * Run by lan-access-firewall.api.spec.ts in a process of its own, with a
 * stand-in powershell.exe on its PATH: prints how the server reads the
 * firewall's answer (true, false or null).
 */
process.stdout.write(`reading=${JSON.stringify(await isFirewallBlocking())}\n`)
