import { existsSync } from 'node:fs'

import { isCoreMidiUsable } from './isCoreMidiUsable'
import {
  DEFAULT_MIDI_CONFIG,
  LED_VELOCITY_OFF,
  LED_VELOCITY_ON,
  type MIDIConfig,
  type MIDIDevice,
  type MIDIInputMessage,
} from './types'
import { warmUpCoreMidi } from './warmUpCoreMidi'
import { midiLogger } from '../../utils/fileLogger'
import { getMidiNativeModulePath } from '../../utils/paths'

// Lazy-loaded easymidi module (may not be available in production builds)
let easymidi: typeof import('easymidi') | null = null
let midiAvailable = true
let midiLoadAttempted = false
// macOS: the native module may only load once the CoreMIDI warm-up ran
// (initializeMIDI). Other platforms need no warm-up.
let coreMidiWarmUpDone = process.platform !== 'darwin'
let coreMidiWarmUp: Promise<void> | null = null

async function runCoreMidiWarmUp(): Promise<void> {
  if (!(await warmUpCoreMidi())) {
    midiLogger.warn('CoreMIDI warm-up failed, trying MIDI anyway')
  }
  coreMidiWarmUpDone = true
}

// A request waits at most this long for the warm-up, then MIDI answers as
// "not available yet" rather than hanging behind a stuck helper.
const MIDI_READY_WAIT_MS = 5000

/** Resolves once MIDI start-up is done (see initializeMIDI), or after 5 s at most. */
export function whenMIDIReady(): Promise<void> {
  if (!coreMidiWarmUp) return Promise.resolve()
  return Promise.race([coreMidiWarmUp, Bun.sleep(MIDI_READY_WAIT_MS)])
}

/**
 * Attempts to load the MIDI native module from the bundled resources path.
 * This is needed because Bun's compiled binaries don't include native modules.
 */
function tryLoadBundledMidi(): typeof import('easymidi') | null {
  const bundledPath = getMidiNativeModulePath()
  if (!bundledPath) return null

  if (!existsSync(bundledPath)) {
    midiLogger.debug(`Bundled MIDI native module not found at ${bundledPath}`)
    return null
  }

  try {
    // Load the native module directly
    const nativeMidi = require(bundledPath)
    midiLogger.info(
      `Loaded MIDI native module from bundled path: ${bundledPath}`,
    )

    // Create a minimal easymidi-compatible wrapper
    return createEasymidiWrapper(nativeMidi)
  } catch (error) {
    midiLogger.warn(
      `Failed to load bundled MIDI module: ${error instanceof Error ? error.message : error}`,
    )
    return null
  }
}

/**
 * Creates an easymidi-compatible wrapper around the raw @julusian/midi native module
 */
function createEasymidiWrapper(nativeMidi: {
  Input: new (
    callback: (deltaTime: number, message: Uint8Array) => void,
  ) => {
    getPortCount: () => number
    getPortName: (port: number) => string
    openPort: (port: number) => void
    closePort: () => void
    destroy: () => void
    isPortOpen: () => boolean
  }
  Output: new () => {
    getPortCount: () => number
    getPortName: (port: number) => string
    openPort: (port: number) => void
    closePort: () => void
    destroy: () => void
    isPortOpen: () => boolean
    sendMessage: (message: Buffer) => void
  }
}): typeof import('easymidi') {
  // Get list of input device names
  function getInputs(): string[] {
    try {
      const tempInput = new nativeMidi.Input(() => {})
      const count = tempInput.getPortCount()
      const names: string[] = []
      for (let i = 0; i < count; i++) {
        names.push(tempInput.getPortName(i))
      }
      tempInput.destroy()
      return names
    } catch {
      return []
    }
  }

  // Get list of output device names
  function getOutputs(): string[] {
    try {
      const tempOutput = new nativeMidi.Output()
      const count = tempOutput.getPortCount()
      const names: string[] = []
      for (let i = 0; i < count; i++) {
        names.push(tempOutput.getPortName(i))
      }
      tempOutput.destroy()
      return names
    } catch {
      return []
    }
  }

  class Input {
    private input: ReturnType<typeof nativeMidi.Input.prototype.constructor>
    private listeners: Map<
      string,
      Set<(msg: Record<string, unknown>) => void>
    > = new Map()

    constructor(name: string) {
      this.input = new nativeMidi.Input(
        (deltaTime: number, message: Uint8Array) => {
          const msg = this.parseMessage(Array.from(message))
          if (msg) {
            const eventListeners = this.listeners.get(msg._type as string)
            if (eventListeners) {
              for (const listener of eventListeners) {
                listener(msg)
              }
            }
          }
        },
      )

      // Find and open the port by name
      const count = this.input.getPortCount()
      for (let i = 0; i < count; i++) {
        if (this.input.getPortName(i) === name) {
          this.input.openPort(i)
          break
        }
      }
    }

    private parseMessage(bytes: number[]): Record<string, unknown> | null {
      const status = bytes[0]
      if (status === undefined) return null

      const type = status & 0xf0
      const channel = status & 0x0f

      if (type === 0x90 && bytes[2] !== undefined && bytes[2] > 0) {
        return { _type: 'noteon', channel, note: bytes[1], velocity: bytes[2] }
      }
      if (type === 0x80 || (type === 0x90 && bytes[2] === 0)) {
        return { _type: 'noteoff', channel, note: bytes[1], velocity: bytes[2] }
      }
      if (type === 0xb0) {
        return { _type: 'cc', channel, controller: bytes[1], value: bytes[2] }
      }
      return null
    }

    on(event: string, callback: (msg: Record<string, unknown>) => void): this {
      if (!this.listeners.has(event)) {
        this.listeners.set(event, new Set())
      }
      this.listeners.get(event)?.add(callback)
      return this
    }

    removeAllListeners(): void {
      this.listeners.clear()
    }

    close(): void {
      this.input.closePort()
      this.input.destroy()
    }

    isPortOpen(): boolean {
      return this.input.isPortOpen()
    }
  }

  class Output {
    private output: ReturnType<typeof nativeMidi.Output.prototype.constructor>

    constructor(name: string) {
      this.output = new nativeMidi.Output()

      // Find and open the port by name
      const count = this.output.getPortCount()
      for (let i = 0; i < count; i++) {
        if (this.output.getPortName(i) === name) {
          this.output.openPort(i)
          break
        }
      }
    }

    send(type: string, params: Record<string, number>): void {
      let message: number[] = []

      // Use nullish coalescing (??) instead of || to properly handle 0 values
      // This is critical for LED control where velocity 0 means OFF
      if (type === 'noteon') {
        message = [
          0x90 | (params.channel ?? 0),
          params.note ?? 0,
          params.velocity ?? 127,
        ]
      } else if (type === 'noteoff') {
        message = [
          0x80 | (params.channel ?? 0),
          params.note ?? 0,
          params.velocity ?? 0,
        ]
      } else if (type === 'cc') {
        message = [
          0xb0 | (params.channel ?? 0),
          params.controller ?? 0,
          params.value ?? 0,
        ]
      }

      if (message.length > 0) {
        this.output.sendMessage(Buffer.from(message))
      }
    }

    close(): void {
      this.output.closePort()
      this.output.destroy()
    }

    isPortOpen(): boolean {
      return this.output.isPortOpen()
    }
  }

  return {
    getInputs,
    getOutputs,
    Input: Input as unknown as typeof import('easymidi').Input,
    Output: Output as unknown as typeof import('easymidi').Output,
  } as typeof import('easymidi')
}

function loadMidi(): boolean {
  if (midiLoadAttempted) return midiAvailable
  if (!coreMidiWarmUpDone) return false
  midiLoadAttempted = true

  // On macOS the native module aborts the whole process when CoreMIDI refuses
  // a client, so get one ourselves first (an error code, never a crash).
  if (!isCoreMidiUsable()) {
    midiAvailable = false
    easymidi = null
    return false
  }

  // First try to load from bundled resources (production builds)
  easymidi = tryLoadBundledMidi()
  if (easymidi) {
    midiAvailable = true
    return true
  }

  // Fall back to standard require (development)
  try {
    // Dynamic require to avoid crash at import time
    easymidi = require('easymidi')
    midiAvailable = true
    midiLogger.info('MIDI native module loaded successfully')
  } catch (error) {
    midiAvailable = false
    easymidi = null
    midiLogger.warn(
      `MIDI native module not available: ${error instanceof Error ? error.message : error}`,
    )
    midiLogger.warn('MIDI features will be disabled')
  }
  return midiAvailable
}

// Current state
let config: MIDIConfig = { ...DEFAULT_MIDI_CONFIG }
let currentInput: import('easymidi').Input | null = null
let currentOutput: import('easymidi').Output | null = null

// Store the name of the device the user selected. Persists across disconnects
// so the reconnection loop knows what to watch for.
let connectedInputName: string | null = null
let connectedOutputName: string | null = null

// Reconnection state
let isReconnecting = false
/** When the saved devices went missing, so the search can slow down. */
let reconnectingSince = 0

// MIDI has no device-change notification here (RtMidi), so devices are
// scanned, and only while one is wanted: often while it is in use, so an
// unplug and replug is caught at once; often for a while after it went missing
// (someone replugging it), then rarely. Opening the device list looks at once.
const CHECK_IN_USE_MS = 2500
const SEARCH_FAST_MS = 2500
const SEARCH_FAST_FOR_MS = 2 * 60_000
const SEARCH_SLOW_MS = 30_000
let deviceCheckTimer: ReturnType<typeof setTimeout> | null = null
let isMonitoring = false

// Callback for MIDI messages to be sent via WebSocket
type MIDIMessageCallback = (message: MIDIInputMessage) => void
let messageCallback: MIDIMessageCallback | null = null

// Callback for connection status changes
type ConnectionStatusCallback = (
  status: ReturnType<typeof getConnectionStatus> & { isReconnecting: boolean },
) => void
let connectionStatusCallback: ConnectionStatusCallback | null = null

// Callback for device list changes (used to notify clients when devices reconnect)
type DevicesChangedCallback = (
  devices: ReturnType<typeof getAllDevices>,
) => void
let devicesChangedCallback: DevicesChangedCallback | null = null

/**
 * Get list of available MIDI input devices
 */
export function getInputDevices(): MIDIDevice[] {
  if (!loadMidi() || !easymidi) return []

  try {
    const inputs = easymidi.getInputs()
    return inputs.map((name, index) => ({
      id: index,
      name,
      type: 'input' as const,
    }))
  } catch (error) {
    midiLogger.error(`Failed to get input devices: ${error}`)
    return []
  }
}

/**
 * Get list of available MIDI output devices
 */
export function getOutputDevices(): MIDIDevice[] {
  if (!loadMidi() || !easymidi) return []

  try {
    const outputs = easymidi.getOutputs()
    return outputs.map((name, index) => ({
      id: index,
      name,
      type: 'output' as const,
    }))
  } catch (error) {
    midiLogger.error(`Failed to get output devices: ${error}`)
    return []
  }
}

/**
 * Get all available MIDI devices
 */
export function getAllDevices(): {
  inputs: MIDIDevice[]
  outputs: MIDIDevice[]
} {
  return {
    inputs: getInputDevices(),
    outputs: getOutputDevices(),
  }
}

/**
 * Handle incoming MIDI note on message
 * Debouncing is handled by the shortcuts handler in shortcuts.ts
 */
function handleNoteOn(msg: {
  note: number
  velocity: number
  channel: number
}) {
  const message: MIDIInputMessage = {
    type: msg.velocity > 0 ? 'note_on' : 'note_off',
    channel: msg.channel,
    note: msg.note,
    value: msg.velocity,
    timestamp: Date.now(),
  }

  midiLogger.info(
    `Note ${msg.velocity > 0 ? 'on' : 'off'}: note=${msg.note} velocity=${msg.velocity} channel=${msg.channel}`,
  )

  if (messageCallback) {
    midiLogger.debug('Calling messageCallback')
    messageCallback(message)
  } else {
    midiLogger.warn('No messageCallback registered!')
  }
}

/**
 * Handle incoming MIDI note off message
 */
function handleNoteOff(msg: {
  note: number
  velocity: number
  channel: number
}) {
  const message: MIDIInputMessage = {
    type: 'note_off',
    channel: msg.channel,
    note: msg.note,
    value: msg.velocity,
    timestamp: Date.now(),
  }

  midiLogger.debug(
    `Note off: note=${msg.note} velocity=${msg.velocity} channel=${msg.channel}`,
  )

  if (messageCallback) {
    messageCallback(message)
  }
}

/**
 * Handle incoming MIDI control change message
 * Debouncing is handled by the shortcuts handler in shortcuts.ts
 */
function handleControlChange(msg: {
  controller: number
  value: number
  channel: number
}) {
  const message: MIDIInputMessage = {
    type: 'control_change',
    channel: msg.channel,
    controller: msg.controller,
    value: msg.value,
    timestamp: Date.now(),
  }

  midiLogger.info(
    `Control change: controller=${msg.controller} value=${msg.value} channel=${msg.channel}`,
  )

  if (messageCallback) {
    messageCallback(message)
  }
}

/**
 * Connect to a MIDI input device by name.
 * @param deviceName - The exact device name as reported by easymidi.getInputs()
 * @param startReconnectOnFail - If true and the device isn't currently
 *   available, remember the name and poll for it instead of failing silently.
 */
export function connectInput(
  deviceName: string,
  startReconnectOnFail = false,
): boolean {
  if (!loadMidi() || !easymidi) {
    midiLogger.warn('Cannot connect to input: MIDI not available')
    return false
  }

  midiLogger.info(`Attempting to connect to input device "${deviceName}"...`)

  // Remember the target name across the disconnect call so a failed
  // open still leaves us watching for the right device.
  disconnectInput(false)
  connectedInputName = deviceName

  try {
    const inputs = easymidi.getInputs()
    midiLogger.debug(`Available inputs: ${JSON.stringify(inputs)}`)

    if (!inputs.includes(deviceName)) {
      midiLogger.debug(`Device "${deviceName}" not found in available inputs`)
      if (startReconnectOnFail) {
        startReconnecting()
        startDeviceMonitoring()
      }
      return false
    }

    currentInput = new easymidi.Input(deviceName)

    currentInput.on('noteon', handleNoteOn)
    currentInput.on('noteoff', handleNoteOff)
    currentInput.on('cc', handleControlChange)

    config.inputDeviceName = deviceName
    midiLogger.info(`✓ Connected to MIDI input: ${deviceName}`)
    midiLogger.info(`Listening for MIDI events...`)

    startDeviceMonitoring()

    return true
  } catch (error) {
    midiLogger.error(
      `Failed to connect to input device "${deviceName}": ${error}`,
    )
    currentInput = null
    if (startReconnectOnFail) {
      startReconnecting()
      startDeviceMonitoring()
    }
    return false
  }
}

/**
 * Disconnect from current MIDI input device
 * @param clearName - Whether to clear the stored device name (false when reconnecting)
 */
export function disconnectInput(clearName = true) {
  if (currentInput) {
    // Remove listeners first (may not exist in all implementations)
    try {
      currentInput.removeAllListeners()
    } catch (error) {
      midiLogger.debug(`removeAllListeners not available: ${error}`)
    }

    // Always try to close, regardless of removeAllListeners result
    try {
      currentInput.close()
      midiLogger.info('Disconnected from MIDI input')
    } catch (error) {
      midiLogger.error(`Error closing input: ${error}`)
    }

    currentInput = null
  }
  config.inputDeviceName = null
  if (clearName) {
    connectedInputName = null
  }
}

/**
 * Connect to a MIDI output device by name.
 * @param deviceName - The exact device name as reported by easymidi.getOutputs()
 * @param startReconnectOnFail - If true and the device isn't currently
 *   available, remember the name and poll for it instead of failing silently.
 */
export async function connectOutput(
  deviceName: string,
  startReconnectOnFail = false,
): Promise<boolean> {
  if (!loadMidi() || !easymidi) {
    midiLogger.warn('Cannot connect to output: MIDI not available')
    return false
  }

  disconnectOutput(false)
  connectedOutputName = deviceName

  try {
    const outputs = easymidi.getOutputs()

    if (!outputs.includes(deviceName)) {
      midiLogger.debug(`Device "${deviceName}" not found in available outputs`)
      if (startReconnectOnFail) {
        startReconnecting()
        startDeviceMonitoring()
      }
      return false
    }

    currentOutput = new easymidi.Output(deviceName)

    config.outputDeviceName = deviceName
    midiLogger.info(`Connected to MIDI output: ${deviceName}`)

    // Windows doesn't reset port state when opening (unlike macOS CoreMIDI),
    // so we always clear the LEDs ourselves. Awaited so the client's first
    // LED refresh after connect doesn't race the batch we're sending here.
    await resetAllLEDs()

    startDeviceMonitoring()

    return true
  } catch (error) {
    midiLogger.error(
      `Failed to connect to output device "${deviceName}": ${error}`,
    )
    currentOutput = null
    if (startReconnectOnFail) {
      startReconnecting()
      startDeviceMonitoring()
    }
    return false
  }
}

/**
 * Disconnect from current MIDI output device
 * @param clearName - Whether to clear the stored device name (false when reconnecting)
 */
export function disconnectOutput(clearName = true) {
  if (currentOutput) {
    try {
      currentOutput.close()
      midiLogger.info('Disconnected from MIDI output')
    } catch (error) {
      midiLogger.error(`Error disconnecting output: ${error}`)
    }
    currentOutput = null
  }
  config.outputDeviceName = null
  if (clearName) {
    connectedOutputName = null
  }
}

/**
 * Set LED state for a specific note
 */
export function setLED(note: number, on: boolean) {
  if (!currentOutput) {
    midiLogger.debug('Cannot set LED: no output device connected')
    return
  }

  try {
    currentOutput.send('noteon', {
      note,
      velocity: on ? LED_VELOCITY_ON : LED_VELOCITY_OFF,
      channel: 0,
    })
    midiLogger.debug(`LED ${note} set to ${on ? 'ON' : 'OFF'}`)
  } catch (error) {
    midiLogger.error(`Error setting LED ${note}: ${error}`)
  }
}

/**
 * Set multiple LED states at once
 */
export function setAllLEDs(ledStates: Array<{ note: number; on: boolean }>) {
  for (const { note, on } of ledStates) {
    setLED(note, on)
  }
}

/**
 * Turn off all LEDs (for cleanup)
 */
export function turnOffAllLEDs(notes: number[]) {
  for (const note of notes) {
    setLED(note, false)
  }
}

/**
 * Delay helper for async operations
 */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Reset all LEDs to off state
 * Used on device connection to ensure clean initial state across all platforms
 * Windows doesn't reset MIDI port state on open unlike macOS CoreMIDI
 *
 * IMPORTANT: Messages are sent with small delays to prevent overwhelming
 * the MIDI controller's receive buffer. In release mode, the optimized code
 * executes too fast and can cause buffer overflow, leaving LEDs in undefined states.
 */
async function resetAllLEDs() {
  if (!currentOutput) return

  midiLogger.debug('Resetting all LEDs to off state')

  // Capture output reference to ensure it's still valid throughout the async operation
  const output = currentOutput

  // Reset notes 0-63 which covers most MIDI controllers (pads, buttons)
  // APC Mini uses 0-63 for buttons, Launchpad uses similar ranges
  // Send in batches with delays to prevent buffer overflow
  const BATCH_SIZE = 8
  const BATCH_DELAY_MS = 5 // 5ms delay between batches

  for (let batch = 0; batch < 64 / BATCH_SIZE; batch++) {
    const startNote = batch * BATCH_SIZE
    const endNote = Math.min(startNote + BATCH_SIZE, 64)

    for (let note = startNote; note < endNote; note++) {
      try {
        output.send('noteon', {
          note,
          velocity: LED_VELOCITY_OFF,
          channel: 0,
        })
      } catch {
        // Ignore individual note errors, continue with reset
      }
    }

    // Add delay between batches (except after the last batch)
    if (batch < 64 / BATCH_SIZE - 1) {
      await delay(BATCH_DELAY_MS)
    }
  }

  midiLogger.debug('All LEDs reset complete')
}

/**
 * Set callback for MIDI messages
 */
export function setMessageCallback(callback: MIDIMessageCallback | null) {
  messageCallback = callback
}

/**
 * Set callback for connection status changes
 */
export function setConnectionStatusCallback(
  callback: ConnectionStatusCallback | null,
) {
  connectionStatusCallback = callback
}

/**
 * Set callback for device list changes
 */
export function setDevicesChangedCallback(
  callback: DevicesChangedCallback | null,
) {
  devicesChangedCallback = callback
}

/**
 * Broadcast connection status to clients
 */
function broadcastConnectionStatus() {
  if (connectionStatusCallback) {
    const status = getConnectionStatus()
    midiLogger.debug(
      `Broadcasting connection status: isReconnecting=${isReconnecting}, ` +
        `inputConnected=${status.inputConnected}, outputConnected=${status.outputConnected}`,
    )
    connectionStatusCallback({ ...status, isReconnecting })
  } else {
    midiLogger.debug(
      'No connection status callback registered, skipping broadcast',
    )
  }
}

/**
 * Broadcast device list to clients
 */
function broadcastDevices() {
  if (devicesChangedCallback) {
    const devices = getAllDevices()
    devicesChangedCallback(devices)
  }
}

/**
 * Unified device status check and reconnection handler
 * This consolidates what was previously two separate intervals into one,
 * reducing redundant MIDI system calls by 50%
 */
function checkDeviceStatusAndReconnect() {
  if (!loadMidi() || !easymidi) return

  // Get device lists once (shared between status check and reconnection)
  let inputs: string[]
  let outputs: string[]
  try {
    inputs = easymidi.getInputs()
    outputs = easymidi.getOutputs()
  } catch (error) {
    midiLogger.debug(`Failed to enumerate MIDI devices: ${error}`)
    return
  }

  let needsReconnect = false

  // Check if input device is still available
  if (connectedInputName && currentInput) {
    const inputStillExists = inputs.includes(connectedInputName)
    if (!inputStillExists) {
      midiLogger.warn(`MIDI input device "${connectedInputName}" disconnected`)
      disconnectInput(false) // Keep the name for reconnection
      needsReconnect = true
    }
  }

  // Check if output device is still available
  if (connectedOutputName && currentOutput) {
    const outputStillExists = outputs.includes(connectedOutputName)
    if (!outputStillExists) {
      midiLogger.warn(
        `MIDI output device "${connectedOutputName}" disconnected`,
      )
      disconnectOutput(false) // Keep the name for reconnection
      needsReconnect = true
    }
  }

  if (needsReconnect && !isReconnecting) {
    isReconnecting = true
    reconnectingSince = Date.now()
    midiLogger.info('Starting MIDI device reconnection process...')
    broadcastConnectionStatus()
  }

  // If we're in reconnection mode, attempt to reconnect (using same device lists)
  if (isReconnecting) {
    attemptReconnectionWithDevices(inputs, outputs)
  }
}

/**
 * Start the reconnection process (simplified - just sets flag, polling handles the rest)
 */
function startReconnecting() {
  if (isReconnecting) return

  isReconnecting = true
  reconnectingSince = Date.now()
  midiLogger.info('Starting MIDI device reconnection process...')
  broadcastConnectionStatus()

  // Immediately attempt reconnection
  checkDeviceStatusAndReconnect()
}

/**
 * Attempt to reconnect to previously connected devices.
 * Devices are matched by the stored name — never by index. If the name
 * isn't present in the current device list, we keep waiting on the next poll.
 * @param inputs - Pre-fetched list of input device names
 * @param outputs - Pre-fetched list of output device names
 */
async function attemptReconnectionWithDevices(
  inputs: string[],
  outputs: string[],
) {
  midiLogger.debug('Attempting to reconnect MIDI devices...')

  const needInputReconnect =
    currentInput === null && connectedInputName !== null
  const needOutputReconnect =
    currentOutput === null && connectedOutputName !== null

  let inputReconnected = !needInputReconnect
  let outputReconnected = !needOutputReconnect

  if (needInputReconnect && connectedInputName) {
    if (inputs.includes(connectedInputName)) {
      midiLogger.info(
        `Found input device "${connectedInputName}", reconnecting...`,
      )
      if (connectInput(connectedInputName)) {
        inputReconnected = true
        midiLogger.info(`✓ Reconnected to input device: ${connectedInputName}`)
      }
    }
  }

  if (needOutputReconnect && connectedOutputName) {
    if (outputs.includes(connectedOutputName)) {
      midiLogger.info(
        `Found output device "${connectedOutputName}", reconnecting...`,
      )
      if (await connectOutput(connectedOutputName)) {
        outputReconnected = true
        midiLogger.info(
          `✓ Reconnected to output device: ${connectedOutputName}`,
        )
      }
    }
  }

  if (inputReconnected && outputReconnected) {
    stopReconnecting()
  }
}

/**
 * Stop the reconnection process
 */
function stopReconnecting() {
  if (!isReconnecting) return

  isReconnecting = false
  midiLogger.info(
    'MIDI device reconnection complete, notifying clients to refresh LED states',
  )

  // Broadcast updated device list and connection status to all clients
  // Device IDs may have changed after reconnection
  // This triggers client-side LED refresh via the isReconnecting transition
  midiLogger.debug(
    'Broadcasting devices and connection status after reconnection',
  )
  broadcastDevices()
  broadcastConnectionStatus()
}

function nextDeviceCheckMs(): number {
  if (!isReconnecting) return CHECK_IN_USE_MS
  return Date.now() - reconnectingSince < SEARCH_FAST_FOR_MS
    ? SEARCH_FAST_MS
    : SEARCH_SLOW_MS
}

function scheduleDeviceCheck() {
  deviceCheckTimer = setTimeout(() => {
    deviceCheckTimer = null
    // Nothing connected and nothing to look for: the scan stops.
    if (connectedInputName === null && connectedOutputName === null) {
      stopDeviceMonitoring()
      return
    }
    checkDeviceStatusAndReconnect()
    if (isMonitoring) scheduleDeviceCheck()
  }, nextDeviceCheckMs())
}

/**
 * Watches the wanted devices: notices one unplugged and reconnects it when it
 * comes back (see CHECK_IN_USE_MS).
 */
function startDeviceMonitoring() {
  if (isMonitoring) return
  isMonitoring = true
  midiLogger.debug('Starting MIDI device monitoring')
  scheduleDeviceCheck()
}

/**
 * Stop device monitoring
 */
function stopDeviceMonitoring() {
  isMonitoring = false
  if (deviceCheckTimer) {
    clearTimeout(deviceCheckTimer)
    deviceCheckTimer = null
    midiLogger.debug('Stopped MIDI device monitoring')
  }
  isReconnecting = false
}

/**
 * Looks for missing saved devices now, e.g. when someone opens the device
 * list, instead of waiting for the next (slow) scan.
 */
export function checkDevicesNow() {
  if (!isReconnecting) return
  checkDeviceStatusAndReconnect()
}

/**
 * Check if MIDI native module is available
 */
export function isMidiAvailable(): boolean {
  return loadMidi()
}

/**
 * Get current MIDI connection status
 */
export function getConnectionStatus() {
  return {
    available: midiAvailable,
    enabled: config.enabled,
    inputConnected: currentInput !== null,
    outputConnected: currentOutput !== null,
    inputDevice: config.inputDeviceName ?? connectedInputName,
    outputDevice: config.outputDeviceName ?? connectedOutputName,
    inputDeviceName: config.inputDeviceName,
    outputDeviceName: config.outputDeviceName,
    isReconnecting,
    reconnectingInputDevice:
      isReconnecting && connectedInputName && currentInput === null
        ? connectedInputName
        : null,
    reconnectingOutputDevice:
      isReconnecting && connectedOutputName && currentOutput === null
        ? connectedOutputName
        : null,
  }
}

/**
 * Get current MIDI configuration
 */
export function getConfig(): MIDIConfig {
  return { ...config }
}

/**
 * Update MIDI configuration
 */
export function updateConfig(updates: Partial<MIDIConfig>) {
  config = { ...config, ...updates }
}

/**
 * Set enabled state
 */
export function setEnabled(enabled: boolean) {
  config.enabled = enabled

  if (!enabled) {
    stopDeviceMonitoring()
    disconnectInput()
    disconnectOutput()
  }
}

/**
 * Initialize MIDI service (called on server startup)
 */
export async function initializeMIDI() {
  midiLogger.info('Initializing MIDI service...')

  if (!coreMidiWarmUpDone) {
    coreMidiWarmUp ??= runCoreMidiWarmUp()
    await coreMidiWarmUp
  }

  // Try to load the MIDI module
  if (!loadMidi()) {
    midiLogger.warn('MIDI service disabled - native module not available')
    return
  }

  const devices = getAllDevices()
  midiLogger.info(
    `Found ${devices.inputs.length} input(s), ${devices.outputs.length} output(s)`,
  )

  for (const device of devices.inputs) {
    midiLogger.info(`  Input ${device.id}: ${device.name}`)
  }
  for (const device of devices.outputs) {
    midiLogger.info(`  Output ${device.id}: ${device.name}`)
  }

  midiLogger.info('Service initialized. Waiting for device connection...')
}

/**
 * Shutdown MIDI service (called on server shutdown)
 */
export function shutdownMIDI() {
  midiLogger.info('Shutting down MIDI service')
  stopDeviceMonitoring()
  disconnectInput()
  disconnectOutput()
}

export { DEFAULT_MIDI_CONFIG } from './types'
// Export types
export type { MIDIConfig, MIDIDevice, MIDIInputMessage }
