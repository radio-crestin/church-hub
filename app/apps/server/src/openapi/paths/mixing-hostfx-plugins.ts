import { errorBody, json, security } from './mixing-schemas'

/** Installing a VST3 or CLAP plug-in from the app into Church Hub's own plug-in folder. */
export const mixingHostFxPluginsPaths = {
  '/api/mixing/hostfx/plugins/install': {
    post: {
      tags: ['Mixing'],
      summary: 'Install a plug-in for Host FX',
      description:
        "An administrator's, with `mixing.setup`, once installed plug-ins are allowed on this computer (Settings › Host FX). The body is the file itself: a `.vst3` or `.clap` (a single file, as on Windows), or a `.zip` of one or more bundles (a macOS or Linux bundle is a folder). It goes into Church Hub's own plug-in folder (`<data>/mixing/hostfx/plugins`), replacing an older copy no Host FX chain plays now, and the plug-ins are scanned again. Plug-ins that come with their own installer are installed with it, then found by `host_fx_plugins` `scan`. `host_fx_plugins` `uninstall` removes one installed here; `host_fx_plugin_folders` adds the folders other plug-ins are in.",
      security,
      parameters: [
        {
          name: 'name',
          in: 'query',
          required: true,
          description:
            'The file name, which says its kind (`.vst3`, `.clap` or `.zip`)',
          schema: { type: 'string' },
        },
      ],
      requestBody: {
        required: true,
        content: {
          'application/octet-stream': {
            schema: { type: 'string', format: 'binary' },
          },
        },
      },
      responses: {
        '200': {
          description:
            'What each bundle holds (`installed[]`: `path`, `plugins`, or `blocked` with why the scan blocked it) and whether a scan still runs (`scanning`)',
          content: json({
            type: 'object',
            properties: {
              data: {
                type: 'object',
                properties: {
                  installed: { type: 'array', items: { type: 'object' } },
                  scanning: { type: 'boolean' },
                },
              },
            },
          }),
        },
        '400': {
          description:
            'Not a plug-in file, a damaged or empty .zip, a link out of its bundle, or installed plug-ins are off on this computer',
          content: errorBody,
        },
        '403': {
          description:
            'Not an administrator, no `mixing.setup`, or a device whose sign-in others may have copied (`data.text.key` `refused.newCodeNeeded`)',
          content: errorBody,
        },
        '409': {
          description: 'A Host FX chain plays a plug-in the file would replace',
          content: errorBody,
        },
        '413': {
          description: 'The file is over 1 GB, or unpacks to over 4 GB',
          content: errorBody,
        },
      },
    },
  },
}
