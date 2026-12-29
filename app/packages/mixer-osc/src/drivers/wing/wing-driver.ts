// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.

import { refineWingField } from './refineWingField.js'
import { WING_COUNTS, WING_NATIVE_PORT, WING_PORT } from './wing-constants.js'
import {
  parseWingDefinitions,
  type WingDefinition,
} from './wing-definitions.js'
import { parseWingDump } from './wing-dump.js'
import {
  NAMED_MODEL,
  readWingField,
  type WingBlock,
  type WingField,
} from './wing-field.js'
import { WingLive } from './wing-live.js'
import { WingMeters, wingMeterAddress } from './wing-meters.js'
import {
  fromWingModelToken,
  isWingModelAddress,
  knowsWingModel,
  learnWingModel,
  type WingModelParam,
  wingModelParamAt,
  wingModelParams,
  wingModelToken,
} from './wing-models.js'
import {
  getWingNodePaths,
  getWingParameters,
  wingField,
  wingFields,
  wingFieldsAt,
  wingNodeFields,
} from './wing-parameters.js'
import { onWingStep, parseWingNumber } from './wing-values.js'
import type { ConsoleDriver } from '../../device/console-driver.js'
import type {
  ConnectionConfig,
  ParameterMetadata,
  ParameterValue,
  SetOptions,
} from '../../device/device-driver.js'
import { MeterState } from '../../device/meter-state.js'
import { RtaState } from '../../device/rta-state.js'
import { assertWritable } from '../../device/write-guard.js'
import { logger } from '../../logger.js'
import { type NodesRead, OscClient } from '../../osc/osc-client.js'
import type { OscArg } from '../../osc/osc-types.js'
import { prepareWingSchema } from '../../scene/scene-schema.js'
import {
  ABSENT_TOKEN,
  formatScnLine,
  humanToScnToken,
  parseScene,
  scnTokenToHuman,
} from '../../scene/scn-format.js'
import { formatDisplayValue, validateValue } from '../shared/conversions.js'
import { pacer } from '../shared/pacer.js'

const ANSWER_MS = 3000
/** A node's dump or description: one packet, asked for again when it is lost. */
const NODE_ANSWER_MS = 1000
const NODE_TRIES = 3
const ASKED_AT_ONCE = 6
/** Before a write is read back; longer for one that loads a model, whose parameters come with it. */
const WRITE_SETTLE_MS = 50
const MODEL_SETTLE_MS = 150
const SCENE_WRITE_BATCH = 16
const SCENE_WRITE_PAUSE_MS = 10

const MODELS: Record<string, string> = {
  'ngc-full': 'WING',
  'wing-compact': 'WING Compact',
  'wing-rack': 'WING Rack',
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** A path's node: `ch/1/eq/1g` → `ch/1/eq`. */
const nodeOf = (path: string) => path.slice(0, path.lastIndexOf('/'))

/** What one dump covers: a strip, a mute group list, a group of sources or outputs. */
function dumpOf(path: string): string {
  const parts = path.split('/')
  if (parts[0] === 'io') return parts.slice(0, 3).join('/')
  return parts[0] === 'mgrp' ? 'mgrp' : parts.slice(0, 2).join('/')
}

/** Asked for one by one: status (`$`) isn't in a dump, and the settings are a few of many. */
const isAskedAlone = (path: string) =>
  path.includes('$') || path.startsWith('cfg/')

/** Runs `task` on every item, a few at a time. */
async function eachOf<T>(
  items: Iterable<T>,
  task: (item: T) => Promise<void>,
): Promise<void> {
  const left = [...items]
  const next = async () => {
    for (let item = left.shift(); item !== undefined; item = left.shift())
      await task(item)
  }
  await Promise.all(Array.from({ length: ASKED_AT_ONCE }, next))
}

/** A read under way: the nodes that stayed silent, and whether changes went unheard meanwhile, which ends it. */
interface WholeRead {
  silent: string[]
  hasMissed: boolean
}

/**
 * A Behringer WING, WING Compact or WING Rack over OSC, in Church Hub's common names and units: `/ch/01/mix/fader` is
 * its `/ch/1/fdr`, `/ch/01/mix/on` its `mute` the other way round, `/ch/01/grp/dca` the DCA tags among its tags. Its
 * changes and meters come over its own connection (WingLive), beside other apps'.
 */
export class WingDriver implements ConsoleDriver {
  readonly deviceType: string = 'wing'
  readonly meterState = new MeterState()
  readonly rtaState = new RtaState()
  private client: OscClient | null = null
  private meters: WingMeters | null = null
  private live: WingLive | null = null
  private reading: WholeRead | null = null
  private address: ConnectionConfig = { ip: '', port: WING_PORT }
  /** The model each swappable block holds (`/ch/01/dyn/mode` → `76LA`), as last read, written or reported. */
  private readonly models = new Map<string, string>()
  private groupTurn: Promise<void> = Promise.resolve()
  /** The nodes asked for their scales before a write; null once the WING left one unanswered. */
  private scaled: Set<string> | null = new Set()

  async connect({ ip, port }: ConnectionConfig): Promise<void> {
    this.address = { ip, port: port || WING_PORT }
    await prepareWingSchema()
    this.client = new OscClient(ip, this.address.port)
    await this.client.bind()
    this.meters = new WingMeters({
      onBank: (address, bank) => {
        const set =
          address === wingMeterAddress('levels') ? 'levels' : 'console'
        if (this.meters?.watches(set)) this.meterState.update(address, bank)
      },
      onRta: (bands) => {
        if (this.isRtaActive) this.rtaState.update(bands)
      },
    })
    await this.meters.open()
    const info = await this.getInfo()
    if (info.error) logger.warn('The WING did not answer, continuing anyway')
    else logger.info('Connected to device', info)
  }

  async disconnect(): Promise<void> {
    this.stopMonitoring()
    this.meters?.close()
    this.meters = null
    this.client?.close()
    this.client = null
    this.models.clear()
    this.scaled = new Set()
  }

  isConnected(): boolean {
    return this.client !== null
  }

  /** `/?` answers "WING,<ip>,<name>,<model>,<serial>,<firmware>". */
  async getInfo(): Promise<Record<string, string>> {
    try {
      const { args } = (await this.osc().ask('/?')).message
      const [, , name = '', model = '', , firmware = ''] = String(
        args[0] ?? '',
      ).split(',')
      return {
        serverName: name,
        consoleModel: MODELS[model.toLowerCase()] ?? (model || 'WING'),
        consoleVersion: firmware,
      }
    } catch {
      return { error: 'Could not get device info' }
    }
  }

  listParameters(section?: string): ParameterMetadata[] {
    const parameters = getWingParameters()
    if (!section) return parameters
    return parameters.filter(
      (p) =>
        p.section.startsWith(section) || p.address.startsWith(`/${section}`),
    )
  }

  async getParameter(address: string): Promise<ParameterValue> {
    const numbered = await this.modelParam(address)
    if (numbered) {
      const raw = await this.ask(numbered.path)
      return this.reported(address, modelValue(numbered.param, raw))
    }
    const field = this.field(address)
    await this.requireNamedModel(field)
    const value = readWingField(field, await this.ask(field.path))
    this.noteModel(address, value)
    return this.reported(address, value)
  }

  async setParameter(
    address: string,
    value: string | number,
    options?: SetOptions,
  ): Promise<ParameterValue> {
    assertWritable(this.field(address).meta, options)
    await this.write(address, value)
    await pause(isWingModelAddress(address) ? MODEL_SETTLE_MS : WRITE_SETTLE_MS)
    return this.getParameter(address)
  }

  async getSnapshot(section?: string): Promise<ParameterValue[]> {
    const lines = await this.getSnapshotScn(section)
    return lines.map((line) => {
      const [address = '', ...tokens] = line.split(' ')
      const values = tokens.join(' ')
      return { address, value: values, displayValue: values }
    })
  }

  async pushSnapshot(
    values: Array<{ address: string; value: string | number }>,
  ): Promise<void> {
    for (const { address, value } of values) {
      await this.setParameter(address, value).catch((error: unknown) =>
        logger.warn(`Failed to set ${address}: ${error}`),
      )
    }
  }

  getSnapshotScn(section?: string): Promise<string[]> {
    const nodes = getWingNodePaths()
    return this.linesOf(
      section ? nodes.filter((node) => node.startsWith(section)) : nodes,
    )
  }

  /** It says so itself when it doesn't have a node: one that stays silent was lost on the way. */
  async readNodes(nodes: string[]): Promise<NodesRead> {
    // Names what is under it, whatever the WING: its answer is nobody's change.
    const network = this.osc().watchNetwork('/main')
    const read: WholeRead = { silent: [], hasMissed: false }
    this.reading = read
    try {
      const paths = nodes.map((node) => node.replace(/^\//, ''))
      const lines = await this.linesOf(paths, read)
      if (read.silent.length > 0)
        throw new Error(
          `The WING did not answer for ${read.silent.length} nodes`,
        )
      // The network is there at the end too: a drop just before it shows by now.
      await this.osc().ask('/?')
      return { lines, isWhole: !network.hasDropped && !read.hasMissed }
    } finally {
      this.reading = null
      network.stop()
    }
  }

  getSnapshotScnNodes(nodes: string[]): Promise<string[]> {
    return this.linesOf(nodes.map((node) => node.replace(/^\//, '')))
  }

  /** Every field of each line as its own message, the models first: loading one sets its parameters to its defaults. */
  async pushSnapshotScn(lines: string[]): Promise<void> {
    const fields = [...parseScene(lines)].flatMap(([node, tokens]) =>
      wingNodeFields(node.slice(1)).flatMap(({ meta }, i) => {
        const token = tokens[i]
        if (token === undefined || token === ABSENT_TOKEN) return []
        const value = wingModelParamAt(meta.address)
          ? fromWingModelToken(token)
          : scnTokenToHuman(token, meta)
        return [{ address: meta.address, value }]
      }),
    )
    const models = fields.filter(({ address }) => isWingModelAddress(address))
    const others = fields.filter(({ address }) => !isWingModelAddress(address))
    await this.writeAll(models)
    if (models.length > 0) await pause(MODEL_SETTLE_MS)
    await this.writeAll(others)
    await pause(WRITE_SETTLE_MS)
  }

  /** Each write goes out as it is made. */
  writeBatch<T>(run: () => Promise<T>): Promise<T> {
    return run()
  }

  startMonitoring(
    onChange: (param: ParameterValue) => void,
    onMissed: () => void = () => {},
  ): () => void {
    const client = this.osc()
    if (!this.meters) throw new Error('Not connected to device')
    this.live = new WingLive({
      ip: this.address.ip,
      nativePort: this.address.port - (WING_PORT - WING_NATIVE_PORT),
      client,
      meters: this.meters,
      nodes: [
        ...new Set(
          wingFields()
            .filter(({ path }) => !path.includes('#'))
            .map(({ path }) => nodeOf(path)),
        ),
      ],
      describe: (node) => this.describe(node),
      onChange: (path, value) => this.report(path, value, onChange),
      onMissed: () => {
        if (this.reading) this.reading.hasMissed = true
        onMissed()
      },
    })
    void this.live.listen(false)
    return () => this.stopMonitoring()
  }

  async listen(again: boolean): Promise<void> {
    // Another model may have been loaded while it was gone.
    if (again) this.models.clear()
    await this.live?.listen(again)
  }

  stopMonitoring(): void {
    this.live?.stop()
    this.live = null
    this.meterState.clear()
    this.rtaState.clear()
  }

  readonly levelMeterAddresses = [wingMeterAddress('levels')]
  readonly consoleMeterAddresses = [wingMeterAddress('console')]
  readonly hasConsoleMeters = true
  readonly hasRta = true

  get noLevels(): boolean {
    return this.live?.isRefused ?? false
  }

  startMeters(): void {
    this.meters?.start('levels')
  }
  stopMeters(): void {
    this.meters?.stop('levels')
    this.meterState.clear()
  }
  get isMetering(): boolean {
    return this.meters?.watches('levels') ?? false
  }

  startConsoleMeters(): void {
    this.meters?.start('console')
  }
  stopConsoleMeters(): void {
    this.meters?.stop('console')
    for (const address of this.consoleMeterAddresses)
      this.meterState.delete(address)
  }
  get isConsoleMetering(): boolean {
    return this.meters?.watches('console') ?? false
  }

  async setRtaSource(stripId: string): Promise<boolean> {
    const strip = stripNumber(stripId)
    if (strip === null) return false
    this.osc().send('/cfg/rta/rtatap', 'POSTEQ')
    this.osc().send('/cfg/rta/rtasrc', strip)
    return true
  }
  startRta(): void {
    this.meters?.start('rta')
  }
  stopRta(): void {
    this.meters?.stop('rta')
    this.rtaState.clear()
  }
  get isRtaActive(): boolean {
    return this.meters?.watches('rta') ?? false
  }

  /** Reads which model a block holds and, the first time it is met, what it is made of. */
  async loadModel(typeAddress: string): Promise<void> {
    await this.modelParamsOf(typeAddress)
  }

  /** Asks for the scale of a number before its first write, when the WING's own connection hasn't read it yet. */
  async learnScale(address: string): Promise<void> {
    const field = wingField(address)
    if (!field || field.isScaled || !hasSteps(field)) return
    const node = nodeOf(field.path)
    if (!this.scaled || this.scaled.has(node)) return
    this.scaled.add(node)
    const definitions = await this.describe(node)
    if (definitions.length > 0) return
    logger.warn('The WING gave no scale, its values are kept as read', { node })
    this.scaled = null
  }

  onScale(address: string, value: string | number): string | number {
    const field = wingField(address)
    return field?.isScaled && typeof value === 'number'
      ? onWingStep(value, field.meta.type)
      : value
  }

  /** The scenes of the show open on the WING, and which one it is in now. */
  async getShow(): Promise<{ name: string; scenes: string[]; active: number }> {
    const definitions = await this.definitions('$ctl/lib')
    const scenes = definitions.find(({ name }) => name === '$scenes')
    return {
      name: String(await this.ask('$ctl/lib/$actshow')),
      scenes: scenes?.values ?? [],
      active: Number(await this.ask('$ctl/lib/$actidx')),
    }
  }

  /** Loads the open show's scene `number` (from 1), as its GO button does. */
  async loadShowScene(number: number): Promise<void> {
    this.osc().send('/$ctl/lib/$actionidx', number)
    await pause(WRITE_SETTLE_MS)
    this.osc().send('/$ctl/lib/$action', 'GO')
  }

  // --- Reading ---

  /** A parameter's value now: its number where it has one, else its text. */
  private async ask(path: string): Promise<string | number> {
    const { args } = await this.osc().request(`/${path}`, ANSWER_MS)
    const [text, , value] = args
    if (typeof value === 'number') return value
    if (typeof text === 'string' || typeof text === 'number') return text
    throw new Error(`No value returned for /${path}`)
  }

  /** Asks until a node answers; null when it never does. */
  private async askNode(
    node: string,
    arg: OscArg,
    silent?: string[],
  ): Promise<OscArg | null> {
    for (let i = 0; i < NODE_TRIES; i++) {
      try {
        const { args } = await this.osc().request(
          `/${node}`,
          NODE_ANSWER_MS,
          arg,
        )
        return args[0] ?? null
      } catch (error) {
        logger.debug('A WING node did not answer', {
          node,
          error: String(error),
        })
      }
    }
    silent?.push(node)
    return null
  }

  /** Scene lines for these nodes, from as few dumps as hold them; a node the WING didn't answer for has no line, and is noted in `read`. */
  private async linesOf(
    nodes: string[],
    read?: WholeRead,
  ): Promise<string[]> {
    const wanted = nodes.map((node) => ({ node, fields: wingNodeFields(node) }))
    const paths = wanted.flatMap(({ fields }) => fields.map(({ path }) => path))
    const alone = new Set(paths.filter(isAskedAlone))
    const dumps = new Set(paths.filter((p) => !isAskedAlone(p)).map(dumpOf))
    const values = new Map<string, string | number>()
    await eachOf(dumps, async (dump) => {
      if (read?.hasMissed) return
      const text = await this.askNode(dump, '*', read?.silent)
      if (typeof text !== 'string') return
      for (const [path, value] of parseWingDump(dump, text))
        values.set(path, value)
    })
    await eachOf(alone, async (path) => {
      if (read?.hasMissed) return
      const value = await this.ask(path).catch(() => null)
      if (value !== null) values.set(path, value)
    })
    if (read?.hasMissed) return []
    const lines: string[] = []
    const pace = pacer()
    for (const { node, fields } of wanted) {
      const line = await this.lineOf(node, fields, values)
      if (line) lines.push(line)
      await pace()
    }
    logger.info('Snapshot taken', { nodes: nodes.length, lines: lines.length })
    return lines
  }

  private async lineOf(
    node: string,
    fields: WingField[],
    values: Map<string, string | number>,
  ): Promise<string | null> {
    const numbered = wingModelParamAt(`/${node}/01`)
    if (numbered) {
      const model = this.modelIn(numbered.typeAddress, values)
      if (model === null) return null
      const params = await this.modelParamsOf(numbered.typeAddress, model)
      const base = nodeOf(this.field(numbered.typeAddress).path)
      const tokens = params.map((param) => {
        const raw = values.get(`${base}/${param.key}`)
        return raw === undefined
          ? ABSENT_TOKEN
          : wingModelToken(param, modelValue(param, raw))
      })
      return formatScnLine({ node: `/${node}`, values: tokens })
    }
    let known = false
    const tokens = fields.map((field) => {
      const raw = values.get(field.path)
      if (raw === undefined || !this.holdsNamed(field, values))
        return ABSENT_TOKEN
      known = true
      const value = readWingField(field, raw)
      this.noteModel(field.meta.address, value)
      return humanToScnToken(value, field.meta)
    })
    return known ? formatScnLine({ node: `/${node}`, values: tokens }) : null
  }

  // --- Writing ---

  private async write(address: string, value: string | number): Promise<void> {
    const numbered = await this.modelParam(address)
    if (numbered) {
      const wire = modelWire(numbered.param, value)
      this.send(numbered.path, wire, !numbered.param.choice)
      return
    }
    const field = this.field(address)
    await this.requireNamedModel(field)
    const { type } = field.meta
    if (type.kind === 'bitmap') {
      await this.writeGroups(field, validateValue(value, type))
      return
    }
    const wire = field.toWing(validateValue(value, type), type)
    this.send(field.path, wire, isFloat(field))
    if (isWingModelAddress(address)) this.models.delete(address)
  }

  /** A strip's DCAs and its mute groups are one list on the WING: read and written in turn, so two writes at once keep each other's. */
  private writeGroups(field: WingField, value: string | number): Promise<void> {
    const turn = this.groupTurn.then(async () => {
      const held = String(await this.ask(field.path))
      this.send(field.path, field.toWing(value, field.meta.type, held), false)
    })
    this.groupTurn = turn.catch(() => {})
    return turn
  }

  private async writeAll(
    values: { address: string; value: string | number }[],
  ): Promise<void> {
    let sent = 0
    for (const { address, value } of values) {
      try {
        await this.write(address, value)
      } catch (error) {
        logger.warn('A scene field was not written', {
          address,
          error: String(error),
        })
      }
      if (++sent % SCENE_WRITE_BATCH === 0) await pause(SCENE_WRITE_PAUSE_MS)
    }
  }

  /** A number as the type the WING keeps it in, so -3 isn't sent as a whole number to a fader. */
  private send(path: string, value: string | number, float: boolean): void {
    if (typeof value === 'number' && float)
      this.osc().sendFloat(`/${path}`, value)
    else this.osc().send(`/${path}`, value)
  }

  // --- Models ---

  private noteModel(address: string, value: string | number): void {
    if (isWingModelAddress(address)) this.models.set(address, String(value))
  }

  private modelIn(
    typeAddress: string,
    values: Map<string, string | number>,
  ): string | null {
    const field = this.field(typeAddress)
    const raw = values.get(field.path)
    if (raw === undefined) return this.models.get(typeAddress) ?? null
    return String(readWingField(field, raw))
  }

  /** Whether a field exists in what was read: one of a block's named model, only while the block holds it. */
  private holdsNamed(
    field: WingField,
    values: Map<string, string | number>,
  ): boolean {
    if (!field.block) return true
    const model = this.modelIn(typeAddressOf(field), values)
    return model === NAMED_MODEL[field.block]
  }

  private async currentModel(typeAddress: string): Promise<string> {
    const known = this.models.get(typeAddress)
    if (known !== undefined) return known
    return String((await this.getParameter(typeAddress)).value)
  }

  /** Refuses a parameter of a model the block doesn't hold: the WING may have one of the same name with another scale. */
  private async requireNamedModel(field: WingField): Promise<void> {
    if (!field.block) return
    const model = await this.currentModel(typeAddressOf(field))
    if (model !== NAMED_MODEL[field.block]) {
      throw new Error(
        `${field.meta.description}: ${typeAddressOf(field)} is ${model} now, whose parameters are numbered (par/01…)`,
      )
    }
  }

  private async modelParamsOf(
    typeAddress: string,
    model?: string,
  ): Promise<WingModelParam[]> {
    const holds = model ?? (await this.currentModel(typeAddress))
    this.models.set(typeAddress, holds)
    const block = wingModelParamAt(
      typeAddress.replace(/\/(mode|type)$/, '/par/01'),
    )?.block as WingBlock
    if (!knowsWingModel(block, holds))
      await this.describe(nodeOf(this.field(typeAddress).path))
    return wingModelParams(block, holds)
  }

  /** A numbered parameter (`/fx/3/par/02`) as the model in its block has it; null for any other address. */
  private async modelParam(
    address: string,
  ): Promise<{ param: WingModelParam; path: string } | null> {
    const at = wingModelParamAt(address)
    if (!at) return null
    const param = (await this.modelParamsOf(at.typeAddress))[at.index - 1]
    if (!param) {
      throw new Error(
        `${address}: ${this.models.get(at.typeAddress)} has no parameter ${at.index}`,
      )
    }
    const node = nodeOf(this.field(at.typeAddress).path)
    return { param, path: `${node}/${param.key}` }
  }

  // --- What the WING says of itself ---

  private async definitions(node: string): Promise<WingDefinition[]> {
    const answer = await this.askNode(node, Buffer.from([0xdd]))
    return Buffer.isBuffer(answer) ? parseWingDefinitions(answer) : []
  }

  /** Asks what a node holds and takes it as said: its parameters' ranges, numbers, and the model it holds. */
  private async describe(node: string): Promise<WingDefinition[]> {
    const typeField = [`${node}/mdl`].flatMap(wingFieldsAt)[0]
    const model = typeField
      ? await this.askModel(typeField).catch(() => null)
      : null
    const definitions = await this.definitions(node)
    this.live?.note(node, definitions)
    const block = typeField && blockOf(typeField.meta.address)
    if (block && model !== null && definitions.length > 0)
      learnWingModel(block, model, definitions)
    for (const definition of definitions) {
      for (const field of wingFieldsAt(`${node}/${definition.name}`)) {
        if (!field.block || model === NAMED_MODEL[field.block])
          refineWingField(field, definition)
      }
    }
    return definitions
  }

  private async askModel(field: WingField): Promise<string> {
    const raw = await this.ask(field.path)
    const model = String(readWingField(field, raw))
    this.models.set(field.meta.address, model)
    return model
  }

  // --- Changes ---

  /** A change the WING reports, by its path, as every parameter of Church Hub's it holds. */
  private report(
    path: string,
    raw: string | number,
    onChange: (param: ParameterValue) => void,
  ): void {
    const [holder] = wingFieldsAt(`${nodeOf(path)}/mdl`)
    if (
      holder &&
      holder.path !== path &&
      !this.models.has(holder.meta.address)
    ) {
      // What the value means depends on the model its block holds: asked first.
      this.askModel(holder)
        .then(() => this.report(path, raw, onChange))
        .catch((error: unknown) =>
          logger.warn('A WING change was not understood', {
            path,
            error: String(error),
          }),
        )
      return
    }
    for (const field of wingFieldsAt(path)) {
      const { address } = field.meta
      if (
        field.block &&
        this.models.get(typeAddressOf(field)) !== NAMED_MODEL[field.block]
      )
        continue
      const value = readWingField(field, raw)
      const retyped =
        isWingModelAddress(address) && this.models.get(address) !== value
      this.noteModel(address, value)
      onChange(this.reported(address, value))
      // Another model: its parameters are others, with other numbers.
      if (retyped) void this.describe(nodeOf(path))
    }
    this.reportNumbered(path, raw, onChange)
  }

  private reportNumbered(
    path: string,
    raw: string | number,
    onChange: (param: ParameterValue) => void,
  ): void {
    const [typeField] = wingFieldsAt(`${nodeOf(path)}/mdl`)
    const block = typeField && blockOf(typeField.meta.address)
    if (!block) return
    const { address } = typeField.meta
    const key = path.slice(path.lastIndexOf('/') + 1)
    const model = this.models.get(address)
    const param = model
      ? wingModelParams(block, model).find((p) => p.key === key)
      : undefined
    if (!param) return
    const number = String(param.index).padStart(2, '0')
    onChange(
      this.reported(
        address.replace(/(mode|type)$/, `par/${number}`),
        modelValue(param, raw),
      ),
    )
  }

  private reported(address: string, value: string | number): ParameterValue {
    const { meta } = this.field(address)
    return { address, value, displayValue: formatDisplayValue(value, meta) }
  }

  private field(address: string): WingField {
    const field = wingField(address)
    if (!field) throw new Error(`Unknown parameter: ${address}`)
    return field
  }

  private osc(): OscClient {
    if (!this.client) throw new Error('Not connected to device')
    return this.client
  }
}

/** Whether the WING keeps the parameter as a float. */
const isFloat = ({ meta: { type } }: WingField) =>
  type.kind === 'level' || type.kind === 'linf' || type.kind === 'logf'

/** Whether its values are steps of a scale the document may give otherwise than the WING. */
const hasSteps = ({ meta: { type } }: WingField) =>
  type.kind === 'linf' || type.kind === 'logf'

const blockOf = (typeAddress: string): WingBlock | undefined =>
  wingModelParamAt(typeAddress.replace(/\/(mode|type)$/, '/par/01'))?.block

/** `/ch/01/dyn/thr` → `/ch/01/dyn/mode`. */
const typeAddressOf = ({ meta, block }: WingField) =>
  meta.address.replace(new RegExp(`/${block}/.*$`), `/${block}/mode`)

/** A model's parameter as it was read: a choice as its place in the list, a number on its scale. */
function modelValue(
  param: WingModelParam,
  raw: string | number,
): string | number {
  if (param.choice) {
    if (typeof raw === 'number') return raw
    const place = param.choices?.findIndex(
      (word) =>
        word.toLowerCase() === raw.toLowerCase() ||
        (raw !== '' && Number(word) === Number(raw)),
    )
    return place === undefined || place < 0 ? Number(raw) || 0 : place
  }
  const value = typeof raw === 'number' ? raw : parseWingNumber(raw)
  return onWingStep(value, modelScale(param))
}

const modelScale = ({ log, min, max, steps }: WingModelParam) =>
  log
    ? ({ kind: 'logf', min, max, steps } as const)
    : ({
        kind: 'linf',
        min,
        max,
        step: Number(((max - min) / Math.max(1, steps - 1)).toFixed(4)) || 1,
      } as const)

/** A model's value as the WING takes it: a switch as 0 or 1, any other choice as its word. */
function modelWire(
  param: WingModelParam,
  value: string | number,
): string | number {
  if (!param.choice) {
    const number = Math.min(
      Math.max(Number(value), Math.min(param.min, param.max)),
      Math.max(param.min, param.max),
    )
    if (!Number.isFinite(number))
      throw new Error(`${param.name}: ${value} is not a number`)
    return onWingStep(number, modelScale(param))
  }
  const choices = param.choices ?? []
  const place = typeof value === 'number' ? value : choices.indexOf(value)
  const word = choices[place]
  if (word === undefined)
    throw new Error(`${param.name} is one of ${choices.join(', ')}`)
  return choices.length === 2 && choices[0] === 'OFF' ? place : word
}

/** A strip's number among the WING's 76, as its analyser's source counts them. */
function stripNumber(stripId: string): number | null {
  const [kind, number] = stripId.split('/')
  const n = Number(number)
  const { channel, auxin, bus, main } = WING_COUNTS
  const before: Record<string, number> = {
    ch: 0,
    auxin: channel,
    bus: channel + auxin,
    main: channel + auxin + bus,
    mtx: channel + auxin + bus + main,
  }
  const offset = before[kind ?? '']
  return offset === undefined || !Number.isInteger(n) ? null : offset + n
}
