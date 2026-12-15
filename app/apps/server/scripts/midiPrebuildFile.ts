import path from 'node:path'

/** Where the bundle keeps the MIDI native module, under its resources folder. */
export const MIDI_NATIVE_RESOURCE = path.join('midi-native', 'midi.node')

/** A @julusian/midi prebuild's native module (e.g. `midi-win32-x64`) in node_modules. */
export function midiPrebuildFile(prebuildName: string): string {
  return path.join(
    __dirname,
    '..',
    '..',
    '..',
    'node_modules',
    '@julusian',
    'midi',
    'prebuilds',
    prebuildName,
    'node-napi-v7.node',
  )
}
