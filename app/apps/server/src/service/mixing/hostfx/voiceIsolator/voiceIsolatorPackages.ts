import ORT_LIBRARY_SHA256 from '../../../../../../../tauri/crates/hostfx/models/onnxruntime.json'

/** A download pinned by its SHA-256. */
export interface PinnedDownload {
  url: string
  sha256: string
}

/** The voice isolator's weights: Inworld's voice-isolator-v1-realtime (Apache-2.0, 233 MB) at the revision its own package pins. */
export const VOICE_ISOLATOR_WEIGHTS = {
  url: 'https://huggingface.co/inworld/voice-isolator/resolve/9b0285b3fe8403aa8e2f1dbb2165a80a4294c970/denoiser_realtime.safetensors',
  sha256: '76598f05523c0669e76562a8b2f31c9d395fca316e80c907ee11775e7497ae0f',
  file: 'denoiser_realtime.safetensors',
}

const VERSION = '1.24.4'
const LATEST = '1.32.0'

/**
 * ONNX Runtime (Microsoft, MIT), Microsoft's own NuGet packages:
 * - Windows: the DirectML build (1.24.4, the last with DirectML) and DirectML.dll, loaded from one folder;
 * - macOS on Apple Silicon: 1.32.0 with CoreML (no Intel macOS build since 1.24);
 * - Linux: the CPU build, 1.32.0.
 * The engine asks for the 1.24 C API, which the newer libraries serve too.
 */
export const ONNX_RUNTIME_PACKAGES = {
  cpu: {
    url: `https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime/${LATEST}/microsoft.ml.onnxruntime.${LATEST}.nupkg`,
    sha256: 'a9150bc2992cbbb6722070da9910e1ffa989a8bfc67bdd5bb8e745ca755641db',
  },
  directml: {
    url: `https://api.nuget.org/v3-flatcontainer/microsoft.ml.onnxruntime.directml/${VERSION}/microsoft.ml.onnxruntime.directml.${VERSION}.nupkg`,
    sha256: '57e9f11b73437bef7a309496135d4c1f96b1a8e9ddba60013fa27bfc1d788681',
  },
  dml: {
    url: 'https://api.nuget.org/v3-flatcontainer/microsoft.ai.directml/1.15.4/microsoft.ai.directml.1.15.4.nupkg',
    sha256: '4e7cb7ddce8cf837a7a75dc029209b520ca0101470fcdf275c1f49736a3615b9',
  },
} satisfies Record<string, PinnedDownload>

export interface RuntimeFile {
  from: keyof typeof ONNX_RUNTIME_PACKAGES
  /** Its path in the package. */
  entry: string
  name: string
  /** The extracted file's SHA-256, pinned per platform in the engine's own models/onnxruntime.json: the engine checks it too before it loads the library. */
  sha256: string
}

/** The ONNX Runtime files this computer needs, the library first: none where none is pinned (an Intel Mac: no build). */
export function onnxRuntimeFiles(
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
): RuntimeFile[] {
  const pinned = (ORT_LIBRARY_SHA256 as Record<string, Record<string, string>>)[
    `${platform}-${arch}`
  ]
  if (!pinned) return []
  return runtimeFilesOf(platform, arch).map((file) => {
    const sha256 = pinned[file.name]
    if (!sha256) {
      throw new Error(
        `models/onnxruntime.json pins no ${file.name} for ${platform}-${arch}`,
      )
    }
    return { ...file, sha256 }
  })
}

function runtimeFilesOf(
  platform: NodeJS.Platform,
  arch: string,
): Omit<RuntimeFile, 'sha256'>[] {
  const arm64 = arch === 'arm64'
  if (platform === 'win32') {
    return [
      {
        from: 'directml',
        entry: `runtimes/win-${arm64 ? 'arm64' : 'x64'}/native/onnxruntime.dll`,
        name: 'onnxruntime.dll',
      },
      {
        from: 'dml',
        entry: `bin/${arm64 ? 'arm64' : 'x64'}-win/DirectML.dll`,
        name: 'DirectML.dll',
      },
    ]
  }
  if (platform === 'darwin') {
    return arm64
      ? [
          {
            from: 'cpu',
            entry: 'runtimes/osx-arm64/native/libonnxruntime.dylib',
            name: 'libonnxruntime.dylib',
          },
        ]
      : []
  }
  return [
    {
      from: 'cpu',
      entry: `runtimes/linux-${arm64 ? 'arm64' : 'x64'}/native/libonnxruntime.so`,
      name: 'libonnxruntime.so',
    },
  ]
}
