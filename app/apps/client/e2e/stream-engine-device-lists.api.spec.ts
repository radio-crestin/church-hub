import { expect, test } from '@playwright/test'

import { parseAvfoundationDevices } from '../../server/src/service/livestream/stream-engine/devices/parseAvfoundationDevices'
import { parseDeviceSources } from '../../server/src/service/livestream/stream-engine/devices/parseDeviceSources'
import { parseDshowDevices } from '../../server/src/service/livestream/stream-engine/devices/parseDshowDevices'

/**
 * The Camera source lists the cameras and microphones as FFmpeg prints them
 * on each OS; the suite runs on one OS at a time, so each list is checked
 * here on FFmpeg's own output.
 */

test('macOS: AVFoundation lists cameras by name, without the screens', () => {
  const output = `[AVFoundation indev @ 0x139e082e0] AVFoundation video devices:
[AVFoundation indev @ 0x139e082e0] [0] MacBook Pro Camera  [uid:6C707041-05AC-0011-0008-000000000001]
[AVFoundation indev @ 0x139e082e0] [1] OBS Virtual Camera
[AVFoundation indev @ 0x139e082e0] [2] Capture screen 0
[AVFoundation indev @ 0x139e082e0] AVFoundation audio devices:
[AVFoundation indev @ 0x139e082e0] [0] BlackHole 2ch  [uid:BlackHole2ch_UID]
[AVFoundation indev @ 0x139e082e0] [1] MacBook Pro Microphone  [uid:BuiltInMicrophoneDevice]
[in#0 @ 0x139e07f40] Error opening input: Input/output error`
  expect(parseAvfoundationDevices(output)).toEqual({
    video: [
      { id: 'MacBook Pro Camera', name: 'MacBook Pro Camera' },
      { id: 'OBS Virtual Camera', name: 'OBS Virtual Camera' },
    ],
    audio: [
      { id: 'BlackHole 2ch', name: 'BlackHole 2ch' },
      { id: 'MacBook Pro Microphone', name: 'MacBook Pro Microphone' },
    ],
  })
})

test('Windows: DirectShow lists video and audio devices, a capture card in both', () => {
  const output = `[dshow @ 0000020e8c5e3a40] "Integrated Camera" (video)
[dshow @ 0000020e8c5e3a40]   Alternative name "@device_pnp_\\\\?\\usb#vid_04f2&pid_b6d9&mi_00#6&2a4bd2e0&0&0000#{65e8773d-8f56-11d0-a3b9-00a0c9223196}\\global"
[dshow @ 0000020e8c5e3a40] "USB Capture HDMI" (audio, video)
[dshow @ 0000020e8c5e3a40]   Alternative name "@device_pnp_\\\\?\\usb#vid_2935&pid_0001"
[dshow @ 0000020e8c5e3a40] "Microphone Array (Realtek(R) Audio)" (audio)
[dshow @ 0000020e8c5e3a40]   Alternative name "@device_cm_{33D9A762-90C8-11D0-BD43-00A0C911CE86}\\wave_{2E6C1A2B}"
[in#0 @ 0000020e8c5e2f00] Error opening input: Immediate exit requested`
  expect(parseDshowDevices(output)).toEqual({
    video: [
      { id: 'Integrated Camera', name: 'Integrated Camera' },
      { id: 'USB Capture HDMI', name: 'USB Capture HDMI' },
    ],
    audio: [
      { id: 'USB Capture HDMI', name: 'USB Capture HDMI' },
      {
        id: 'Microphone Array (Realtek(R) Audio)',
        name: 'Microphone Array (Realtek(R) Audio)',
      },
    ],
  })
})

test('Linux: V4L2 and PulseAudio sources, the default first, no monitors', () => {
  const cameras = `Auto-detected sources for video4linux2,v4l2:
  /dev/video0 [Integrated Camera: Integrated C] (video)
  /dev/video2 [USB Video: USB Video] (video)
`
  const microphones = `Auto-detected sources for pulse:
  alsa_output.pci-0000_00_1f.3.analog-stereo.monitor [Monitor of Built-in Audio Analog Stereo] (audio)
  alsa_input.usb-Focusrite_Scarlett_2i2-00.analog-stereo [Scarlett 2i2 USB Analog Stereo] (audio)
* alsa_input.pci-0000_00_1f.3.analog-stereo [Built-in Audio Analog Stereo] (audio)
`
  expect(parseDeviceSources(cameras)).toEqual([
    { id: '/dev/video0', name: 'Integrated Camera: Integrated C' },
    { id: '/dev/video2', name: 'USB Video: USB Video' },
  ])
  expect(parseDeviceSources(microphones)).toEqual([
    {
      id: 'alsa_input.pci-0000_00_1f.3.analog-stereo',
      name: 'Built-in Audio Analog Stereo',
    },
    {
      id: 'alsa_input.usb-Focusrite_Scarlett_2i2-00.analog-stereo',
      name: 'Scarlett 2i2 USB Analog Stereo',
    },
  ])
})
