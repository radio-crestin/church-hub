import { execFileSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join } from 'node:path'

import { runWindowsPowerShell } from './runWindowsPowerShell'
import {
  createWindowsUser,
  newWindowsTestUser,
  removeWindowsUser,
  startAsWindowsUser,
} from './windowsTestUser'

/** BUILTIN\Administrators and BUILTIN\Users, the same in every language. */
const ADMINISTRATORS = 'S-1-5-32-544'
const USERS = 'S-1-5-32-545'

/**
 * What the API says: network access off, or on and whether it is blocked.
 * Null is unknown, or not read when the log says reading the rules failed.
 */
type Reading = 'off' | 'true' | 'false' | 'null (unknown)' | 'null (not read)'

/** One kind of network's firewall settings, as Get-NetFirewallProfile names them. */
interface FirewallProfile {
  Name: string
  Enabled: string
  DefaultInboundAction: string
  AllowInboundRules: string
}

interface SmokeWindowsFirewallOptions {
  /** The compiled sidecar, in its bundle's layout (resources next to it). */
  binaryPath: string
  /** The bundle's client build, a folder next to the sidecar. */
  clientDist: string
  /** A free port for the sidecar the test user runs. */
  port: number
  waitForServer: (url: string) => Promise<void>
  adminCookie: (baseUrl: string) => Promise<string>
}

/**
 * Only on GitHub's own Windows machines, thrown away after the run: the
 * check makes a user and firewall rules, which a person's PC must never get.
 */
export const canSmokeWindowsFirewall = (): boolean =>
  process.platform === 'win32' &&
  process.env.GITHUB_ACTIONS === 'true' &&
  process.env.RUNNER_ENVIRONMENT === 'github-hosted'

/**
 * Refuses Get-NetFirewallRule as the church's PC does to an ordinary user;
 * GitHub's Windows Server lets that user read the rules. A PowerShell module
 * that stands before Windows' own.
 */
const REFUSING_MODULE = `function Get-NetFirewallRule {
  [CmdletBinding()] param($Direction, $Action, $Enabled, $Name)
  Write-Error 'Access is denied.' -Category PermissionDenied
}
`

const say = (line: string) => process.stdout.write(`  ${line}\n`)
const textOf = (file: string) =>
  existsSync(file) ? readFileSync(file, 'utf8').trim() : ''

const firewallProfiles = (): FirewallProfile[] =>
  JSON.parse(
    runWindowsPowerShell(
      `ConvertTo-Json @(Get-NetFirewallProfile | ForEach-Object { @{ Name = "$($_.Name)"; Enabled = "$($_.Enabled)"; DefaultInboundAction = "$($_.DefaultInboundAction)"; AllowInboundRules = "$($_.AllowInboundRules)" } })`,
    ),
  )

const setFirewallProfile = (profile: FirewallProfile) =>
  runWindowsPowerShell(
    `Set-NetFirewallProfile -Name $env:SMOKE_NAME -Enabled $env:SMOKE_ENABLED -DefaultInboundAction $env:SMOKE_INBOUND -AllowInboundRules $env:SMOKE_RULES`,
    {
      SMOKE_NAME: profile.Name,
      SMOKE_ENABLED: profile.Enabled,
      SMOKE_INBOUND: profile.DefaultInboundAction,
      SMOKE_RULES: profile.AllowInboundRules,
    },
  )

const describeProfiles = (profiles: FirewallProfile[]) =>
  profiles
    .map(
      (profile) =>
        `${profile.Name}: on ${profile.Enabled}, inbound ${profile.DefaultInboundAction}, rules ${profile.AllowInboundRules}`,
    )
    .join('; ')

/** An inbound rule on the program, for every kind of network unless told which. */
const addRule = (
  name: string,
  action: 'Allow' | 'Block',
  program: string,
  profiles = 'Any',
) =>
  runWindowsPowerShell(
    `$null = New-NetFirewallRule -Name $env:SMOKE_RULE -DisplayName $env:SMOKE_RULE -Direction Inbound -Action $env:SMOKE_ACTION -Program $env:SMOKE_PROGRAM -Profile ($env:SMOKE_PROFILES -split ',') -Enabled True`,
    {
      SMOKE_RULE: name,
      SMOKE_ACTION: action,
      SMOKE_PROGRAM: program,
      SMOKE_PROFILES: profiles,
    },
  )

/** The kinds of network this machine is on now, and those it isn't. */
const networkKinds = () =>
  JSON.parse(
    runWindowsPowerShell(
      `$here = @(Get-NetConnectionProfile | ForEach-Object { "$($_.NetworkCategory)" -replace 'DomainAuthenticated', 'Domain' } | Select-Object -Unique)
$others = @('Domain', 'Private', 'Public' | Where-Object { $here -notcontains $_ })
@{ here = $here -join ','; others = $others -join ',' } | ConvertTo-Json`,
    ),
  ) as { here: string; others: string }

/** Removes every rule on the program, Windows' own too; throws if one is left. */
const removeRules = (program: string) =>
  runWindowsPowerShell(
    `function Rules { Get-NetFirewallApplicationFilter | Where-Object Program -eq $env:SMOKE_PROGRAM | Get-NetFirewallRule }
Rules | Remove-NetFirewallRule
if (Rules) { throw 'a firewall rule is still there' }`,
    { SMOKE_PROGRAM: program },
  )

/** Ends every process running from the folder; throws if one is left. */
const stopProcessesIn = (folder: string) =>
  runWindowsPowerShell(
    `function Running { Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($env:SMOKE_FOLDER + '\\', 'OrdinalIgnoreCase') } }
foreach ($try in 1..15) {
  $running = @(Running)
  if ($running.Count -eq 0) { return }
  $running | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Sleep 1
}
throw 'its sidecar is still running'`,
    { SMOKE_FOLDER: folder },
  )

/** The user and program behind the server that answers on the port. */
const serverOn = (port: number) =>
  JSON.parse(
    runWindowsPowerShell(
      `$id = @(Get-NetTCPConnection -State Listen -LocalPort $env:SMOKE_LISTEN_PORT)[0].OwningProcess
$process = Get-CimInstance Win32_Process -Filter "ProcessId = $id"
@{ sid = (Invoke-CimMethod -InputObject $process -MethodName GetOwnerSid).Sid; program = $process.ExecutablePath } | ConvertTo-Json`,
      { SMOKE_LISTEN_PORT: String(port) },
    ),
  ) as { sid: string; program: string }

/**
 * Makes Windows refuse the user, and nobody else, the firewall's COM
 * interface: the user's own registration of its name leads nowhere.
 */
const refuseFirewallRules = (sid: string) =>
  runWindowsPowerShell(
    `$key = "Registry::HKEY_USERS\\$($env:SMOKE_SID)_Classes\\HNetCfg.FwPolicy2\\CLSID"
$null = New-Item -Path $key -Force -Value '{00000000-0000-0000-0000-0000000c0352}'`,
    { SMOKE_SID: sid },
  )

const allowFirewallRules = (sid: string) =>
  runWindowsPowerShell(
    `Remove-Item -Recurse -Path "Registry::HKEY_USERS\\$($env:SMOKE_SID)_Classes\\HNetCfg.FwPolicy2"`,
    { SMOKE_SID: sid },
  )

/**
 * Whether Church Hub, run by an ordinary Windows user, sees that the
 * firewall blocks it (CH-352: reading the rules as an administrator only,
 * it took "Access is denied" for "not blocked"). The compiled sidecar runs
 * as a user made for this, Get-NetFirewallRule refused to it. With a Block
 * rule on it, as Windows makes while its question is open, network access is
 * turned on: that first answer must be that it can't tell yet, the next ones
 * that it is blocked. Its API is then asked with the rules unreadable, with an
 * Allow rule and with none. The firewall is on meanwhile, as on a person's PC.
 * At the end, whatever failed, its settings are put back and the user, its
 * profile, the rules and the folder are removed.
 */
export async function smokeWindowsFirewall({
  binaryPath,
  clientDist,
  port,
  waitForServer,
  adminCookie,
}: SmokeWindowsFirewallOptions): Promise<void> {
  if (!canSmokeWindowsFirewall())
    throw new Error('it runs on a GitHub-hosted Windows machine only')

  const user = newWindowsTestUser()
  // Out of this account's own temp folder, which the user may not open.
  const folder = mkdtempSync(
    join(`${process.env.SystemDrive ?? 'C:'}\\`, 'church-hub-smoke-'),
  )
  const installDir = join(folder, basename(dirname(binaryPath)))
  const program = join(installDir, basename(binaryPath))
  const groupsFile = join(folder, 'groups.csv')
  const rulesFile = join(folder, 'get-netfirewallrule.txt')
  const refusedFile = join(folder, 'get-netfirewallrule-refused.txt')
  const networksFile = join(folder, 'get-netconnectionprofile.txt')
  const logFile = join(folder, 'sidecar.log')

  let profilesBefore: FirewallProfile[] = []

  const prove = async () => {
    profilesBefore = firewallProfiles()
    say(`firewall as found: ${describeProfiles(profilesBefore)}`)
    for (const { Name } of profilesBefore)
      setFirewallProfile({
        Name,
        Enabled: 'True',
        DefaultInboundAction: 'Block',
        AllowInboundRules: 'True',
      })
    say(`firewall for the check: ${describeProfiles(firewallProfiles())}`)
    const sid = createWindowsUser(user)
    execFileSync('icacls', [folder, '/grant', `*${sid}:(OI)(CI)M`], {
      stdio: 'pipe',
      timeout: 30_000,
    })
    cpSync(dirname(binaryPath), installDir, { recursive: true })
    // Network access off, as on a new install.
    mkdirSync(join(folder, 'data'))
    writeFileSync(join(folder, 'data', 'lan-access.json'), '{"on":false}\n')
    addRule(`${user.name}-block`, 'Block', program)

    const modules = join(folder, 'modules')
    mkdirSync(join(modules, 'NetSecurity'), { recursive: true })
    writeFileSync(
      join(modules, 'NetSecurity', 'NetSecurity.psm1'),
      REFUSING_MODULE,
    )
    const readRules = `powershell.exe -NoProfile -NonInteractive -Command "try { 'readable: ' + @(Get-NetFirewallRule -ErrorAction Stop).Count } catch { 'refused: ' + $_ }"`
    const commandFile = join(folder, 'start.cmd')
    writeFileSync(
      commandFile,
      [
        '@echo off',
        `whoami /groups /fo csv /nh > "${groupsFile}" 2>&1`,
        `${readRules} > "${rulesFile}" 2>&1`,
        `powershell.exe -NoProfile -NonInteractive -Command "try { Get-NetConnectionProfile -ErrorAction Stop | ForEach-Object { 'readable: ' + $_.InterfaceAlias + ' is ' + $_.NetworkCategory } } catch { 'refused: ' + $_ }" > "${networksFile}" 2>&1`,
        `set "PSModulePath=${modules};%PSModulePath%"`,
        `${readRules} > "${refusedFile}" 2>&1`,
        `set "PORT=${port}"`,
        'set "TAURI_MODE=true"',
        `set "CHURCH_HUB_RESOURCES_DIR=\\\\?\\${installDir}"`,
        `set "CLIENT_DIST_PATH=${join(installDir, basename(clientDist))}"`,
        `set "DATABASE_PATH=${join(folder, 'data', 'app.db')}"`,
        'set "CHURCH_HUB_BACKEND_URL=https://backend-runtime.smoke.invalid"',
        `"${program}" > "${logFile}" 2>&1`,
        '',
      ].join('\r\n'),
    )
    startAsWindowsUser(user, commandFile, folder)
    const baseUrl = `http://127.0.0.1:${port}`
    await waitForServer(`${baseUrl}/api/database/info`)

    const server = serverOn(port)
    if (
      server.sid !== sid ||
      server.program.toLowerCase() !== program.toLowerCase()
    )
      throw new Error(
        `the server on port ${port} is ${server.program} run by ${server.sid}, not the test user's sidecar`,
      )
    const groups = textOf(groupsFile)
    if (!groups.includes(USERS) || groups.includes(ADMINISTRATORS))
      throw new Error(`the test user isn't an ordinary one:\n${groups}`)
    say(`the sidecar runs as ${user.name}, not an administrator`)
    say(`Get-NetFirewallRule for that user: ${textOf(rulesFile)}`)
    const refused = textOf(refusedFile)
    if (!refused.startsWith('refused:'))
      throw new Error(`Get-NetFirewallRule isn't refused: ${refused}`)
    say(`and for its sidecar, as on the church's PC: ${refused}`)
    say(`Get-NetConnectionProfile for that user: ${textOf(networksFile)}`)

    const cookie = await adminCookie(baseUrl)
    const timesNotRead = () =>
      textOf(logFile).split('Firewall rules not read').length - 1
    const ask = async (method: 'GET' | 'POST'): Promise<Reading> => {
      const before = timesNotRead()
      const res = await fetch(`${baseUrl}/api/network/lan-access`, {
        method,
        headers: { cookie },
      })
      const text = await res.text()
      const { data } = JSON.parse(text) as {
        data?: { on: boolean; blocked: boolean | null }
      }
      if (!data) throw new Error(`lan-access: HTTP ${res.status}: ${text}`)
      if (!data.on) return 'off'
      if (data.blocked !== null) return data.blocked ? 'true' : 'false'
      return timesNotRead() > before ? 'null (not read)' : 'null (unknown)'
    }
    const wrong: string[] = []
    const expectReading = (
      when: string,
      reading: Reading,
      expected: Reading,
    ) => {
      const line = `${when}: ${reading === 'off' ? 'network access' : 'blocked'} is ${reading}`
      say(line)
      if (reading !== expected) wrong.push(`${line}, must be ${expected}`)
    }
    const expectBlocked = async (
      when: string,
      expected: Reading,
      method: 'GET' | 'POST' = 'GET',
    ) => {
      let reading = await ask(method)
      // PowerShell's slow first start can outlast the app's time limit.
      for (let retry = 0; retry < 2; retry++) {
        if (reading !== 'null (not read)' || reading === expected) break
        say(`${when}: the rules weren't read, asking again`)
        reading = await ask(method)
      }
      expectReading(when, reading, expected)
    }

    expectReading('before it is turned on', await ask('GET'), 'off')
    // Never asked again: only the first answer says it can't tell yet.
    expectReading('just turned on', await ask('POST'), 'null (unknown)')
    await expectBlocked('a Block rule on the sidecar', 'true')
    await expectBlocked('turned on again', 'true', 'POST')
    refuseFirewallRules(sid)
    await expectBlocked('the same rule, unreadable', 'null (not read)')
    allowFirewallRules(sid)
    addRule(`${user.name}-allow`, 'Allow', program)
    await expectBlocked('a Block and an Allow rule', 'true')
    // Every rule, as Windows may have added its own when it asked.
    removeRules(program)
    addRule(`${user.name}-allow`, 'Allow', program)
    await expectBlocked('an Allow rule alone', 'false')
    removeRules(program)
    await expectBlocked('no rule', 'null (unknown)')
    // Allowed on private networks only, say, while the network is public.
    const { here, others } = networkKinds()
    say(`this machine's network is ${here}; the others: ${others}`)
    addRule(`${user.name}-allow`, 'Allow', program, others)
    await expectBlocked('allowed on other networks only', 'null (unknown)')
    addRule(`${user.name}-block`, 'Block', program, here)
    await expectBlocked('and blocked on this one', 'true')
    removeRules(program)
    addRule(`${user.name}-allow`, 'Allow', program, here)
    addRule(`${user.name}-block`, 'Block', program, others)
    await expectBlocked('allowed here, blocked on other networks', 'false')
    if (wrong.length > 0)
      throw new Error(
        `Church Hub misreads Windows' firewall when an ordinary user runs it:\n  ${wrong.join('\n  ')}`,
      )
  }

  const failures: string[] = []
  const attempt = async (
    what: string,
    run: () => unknown | Promise<unknown>,
  ) => {
    try {
      await run()
    } catch (error) {
      failures.push(
        `${what}${error instanceof Error ? error.message : String(error)}`,
      )
    }
  }
  await attempt('', prove)
  if (failures.length > 0)
    say(`the test user's sidecar said:\n${textOf(logFile).slice(-4000)}`)
  await attempt('not cleaned up: ', () => stopProcessesIn(folder))
  await attempt('not cleaned up: ', () => removeRules(program))
  for (const profile of profilesBefore)
    await attempt('not put back: ', () => setFirewallProfile(profile))
  await attempt('not put back: ', () => {
    const [before, after] = [profilesBefore, firewallProfiles()].map(
      describeProfiles,
    )
    if (before && before !== after) throw new Error(`${before}, now ${after}`)
  })
  await attempt('not cleaned up: ', () => removeWindowsUser(user))
  await attempt('not cleaned up: ', () =>
    rmSync(folder, { recursive: true, force: true, maxRetries: 10 }),
  )
  if (failures.length > 0) throw new Error(failures.join('\n'))
  say(
    'the firewall is as found; the test user, its profile, the rules and the folder are gone',
  )
}
