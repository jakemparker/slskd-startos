import { utils } from '@start9labs/start-sdk'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import {
  configuredDownloadDir,
  defaultMediaDownloadDir,
  uiHostId,
  uiPort,
} from '../utils'

const secret = () => utils.getDefaultString({ charset: 'a-z,A-Z,0-9', len: 48 })

export const connectDowntify = sdk.Action.withoutInput(
  'connect-downtify',

  async () => ({
    name: i18n('Connect Downtify'),
    description: i18n(
      'Shows the address and read/write API key another app on this server uses to control slskd. Downtify is the usual one. The key is created once and kept across restarts.',
    ),
    warning: null,
    allowedStatuses: 'any',
    group: null,
    visibility: 'enabled',
  }),

  async ({ effects }) => {
    let apiKey = await storeJson.read((s) => s.downtifyApiKey).once()
    if (!apiKey) {
      apiKey = secret()
      await storeJson.merge(effects, { downtifyApiKey: apiKey })
    }
    const address = await sdk.host
      .getBridgeAddress(effects, {
        hostId: uiHostId,
        internalPort: uiPort,
        ssl: false,
      })
      .once()
    if (!address) {
      throw new Error(
        i18n(
          'slskd has no address or API key yet. Start slskd, then try again.',
        ),
      )
    }
    const store = await storeJson.read().once()
    const grants = await sdk.getSharedVolumes(effects).once()
    const configured = store ? configuredDownloadDir(store, grants) : null

    return {
      version: '1' as const,
      title: i18n('Connect Downtify'),
      message: i18n(
        'In Downtify, open Settings, then Audio sources, and turn on Use slskd. Enter this URL as the Server URL, this key as the API key, and the path below as the slskd download folder. Run this action again to see them later.',
      ),
      result: {
        type: 'group' as const,
        value: [
          {
            type: 'single' as const,
            name: 'URL',
            description: null,
            value: `http://${address}`,
            masked: false,
            copyable: true,
            qr: false,
            launchable: false,
          },
          {
            type: 'single' as const,
            name: i18n('API Key'),
            description: null,
            value: apiKey,
            masked: true,
            copyable: true,
            qr: false,
            launchable: false,
          },
          {
            type: 'single' as const,
            name: i18n('Download folder in Downtify'),
            description: configured
              ? i18n(
                  'Completed downloads, as a path inside Downtify. Partials stay in a hidden folder beside this one.',
                )
              : i18n(
                  'Save Download Folder first. With the Media volume granted, the path is /mnt/volumes/Media/Downloads/soulseek.',
                ),
            value: configured ?? defaultMediaDownloadDir,
            masked: false,
            copyable: true,
            qr: false,
            launchable: false,
          },
        ],
      },
    }
  },
)
