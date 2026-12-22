import { randomBytes } from 'node:crypto'

import { runWindowsPowerShell } from './runWindowsPowerShell'

/** A throwaway Windows account, as an ordinary person has: no administrator. */
export interface WindowsTestUser {
  name: string
  password: string
}

export const newWindowsTestUser = (): WindowsTestUser => ({
  name: `ch-smoke-${randomBytes(4).toString('hex')}`,
  // The ending meets any password rule; the value is never printed.
  password: `${randomBytes(24).toString('hex')}Aa1!`,
})

const valuesOf = ({ name, password }: WindowsTestUser) => ({
  SMOKE_USER: name,
  SMOKE_PASSWORD: password,
})

/** Makes the account, in the Users group only, and gives its SID. */
export const createWindowsUser = (user: WindowsTestUser): string =>
  runWindowsPowerShell(
    `$password = ConvertTo-SecureString $env:SMOKE_PASSWORD -AsPlainText -Force
$user = New-LocalUser -Name $env:SMOKE_USER -Password $password -Description 'Church Hub smoke check, removed at its end'
Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $user
$user.SID.Value`,
    valuesOf(user),
  )

/**
 * Starts a .cmd file as the user, with the user's own profile and
 * environment (none of this process's), and gives its process id.
 */
export const startAsWindowsUser = (
  user: WindowsTestUser,
  commandFile: string,
  folder: string,
): number =>
  Number(
    runWindowsPowerShell(
      `$start = New-Object Diagnostics.ProcessStartInfo
$start.FileName = "$env:SystemRoot\\System32\\cmd.exe"
$start.Arguments = '/d /c "' + $env:SMOKE_COMMAND + '"'
$start.WorkingDirectory = $env:SMOKE_FOLDER
$start.UseShellExecute = $false
$start.CreateNoWindow = $true
$start.LoadUserProfile = $true
$start.Domain = $env:COMPUTERNAME
$start.UserName = $env:SMOKE_USER
$start.Password = ConvertTo-SecureString $env:SMOKE_PASSWORD -AsPlainText -Force
[Diagnostics.Process]::Start($start).Id`,
      {
        ...valuesOf(user),
        SMOKE_COMMAND: commandFile,
        SMOKE_FOLDER: folder,
      },
    ),
  )

/** Removes the account and its profile folder; throws if either is left. */
export const removeWindowsUser = ({ name }: WindowsTestUser): string =>
  runWindowsPowerShell(
    `$user = Get-LocalUser | Where-Object Name -eq $env:SMOKE_USER
if (-not $user) { return }
$sid = $user.SID.Value
$folder = $null
# Windows lets go of a profile a moment after its last process ends.
foreach ($try in 1..15) {
  $kept = Get-CimInstance Win32_UserProfile | Where-Object SID -eq $sid
  if (-not $kept) { break }
  $folder = $kept.LocalPath
  try { $kept | Remove-CimInstance } catch { if ($try -eq 15) { Write-Warning "$_" }; Start-Sleep 2 }
}
Remove-LocalUser -SID $sid
if (Get-CimInstance Win32_UserProfile | Where-Object SID -eq $sid) { throw 'its profile is still there' }
if ($folder -and (Test-Path -LiteralPath $folder)) { throw "its folder is still there: $folder" }`,
    { SMOKE_USER: name },
  )
